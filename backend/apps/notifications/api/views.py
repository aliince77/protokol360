from datetime import timedelta

from django.utils import timezone
from rest_framework import mixins, status, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.response import Response

from apps.accounts.models import User
from apps.accounts.rbac import IsApplicationUser, is_system_admin, scope_to_institution
from apps.institutions.models import Institution
from apps.meetings.models import Meeting
from django.conf import settings
from apps.notifications.api.serializers import NotificationSerializer
from apps.notifications.models import Notification, PushSubscription
from apps.notifications.push import is_web_push_enabled, send_web_push_to_users


def _sync_upcoming_meeting_notifications(user):
    now = timezone.now()
    horizon = now + timedelta(minutes=60)
    today = timezone.localdate()

    upcoming_meetings = scope_to_institution(
        Meeting.objects.filter(
            start_time__gte=now,
            start_time__lte=horizon,
        ).exclude(status__in=["cancelled", "completed"]),
        user,
        "institution_id",
    )

    for meeting in upcoming_meetings:
        local_time = timezone.localtime(meeting.start_time).strftime("%H:%M")
        label = "Etkinlik" if meeting.entry_type == "event" else "Toplantı"
        title = f"Yaklaşan {label} ({local_time})"
        already_exists = Notification.objects.filter(
            recipient=user,
            title=title,
            message=meeting.title,
            created_at__date=today,
        ).exists()
        if not already_exists:
            Notification.objects.create(
                recipient=user,
                institution=meeting.institution,
                title=title,
                message=meeting.title,
                link="/meetings",
            )
            send_web_push_to_users(
                [user.id],
                title=title,
                body=meeting.title,
                url="/meetings",
            )


class NotificationViewSet(
    mixins.ListModelMixin,
    mixins.RetrieveModelMixin,
    viewsets.GenericViewSet,
):
    serializer_class = NotificationSerializer
    permission_classes = [IsApplicationUser]

    def get_queryset(self):
        return Notification.objects.filter(recipient=self.request.user)

    def list(self, request, *args, **kwargs):
        _sync_upcoming_meeting_notifications(request.user)
        return super().list(request, *args, **kwargs)

    @action(detail=False, methods=["get"], url_path="unread-count")
    def unread_count(self, request):
        _sync_upcoming_meeting_notifications(request.user)
        count = self.get_queryset().filter(is_read=False).count()
        return Response({"unread_count": count})

    @action(detail=True, methods=["post"])
    def read(self, request, pk=None):
        notification = self.get_object()
        if not notification.is_read:
            notification.is_read = True
            notification.save(update_fields=["is_read"])
        return Response(
            self.get_serializer(notification).data, status=status.HTTP_200_OK
        )

    @action(detail=False, methods=["post"], url_path="read-all")
    def read_all(self, request):
        self.get_queryset().filter(is_read=False).update(is_read=True)
        return Response({"status": "ok"}, status=status.HTTP_200_OK)

    @action(detail=False, methods=["post"], url_path="clear-read")
    def clear_read(self, request):
        deleted_count, _ = self.get_queryset().filter(is_read=True).delete()
        return Response({"deleted_count": deleted_count}, status=status.HTTP_200_OK)

    @action(detail=False, methods=["get"], url_path="push-public-key")
    def push_public_key(self, request):
        return Response(
            {
                "enabled": is_web_push_enabled(),
                "public_key": getattr(settings, "VAPID_PUBLIC_KEY", "") or "",
            },
            status=status.HTTP_200_OK,
        )

    @action(detail=False, methods=["post"], url_path="push-subscribe")
    def push_subscribe(self, request):
        endpoint = (request.data.get("endpoint") or "").strip()
        keys = request.data.get("keys") or {}
        p256dh = (keys.get("p256dh") or "").strip() if isinstance(keys, dict) else ""
        auth = (keys.get("auth") or "").strip() if isinstance(keys, dict) else ""

        if not endpoint or not p256dh or not auth:
            raise ValidationError(
                {"detail": "Geçerli bir push abonelik bilgisi (endpoint, keys) gereklidir."}
            )

        PushSubscription.objects.update_or_create(
            endpoint=endpoint,
            defaults={
                "user": request.user,
                "p256dh": p256dh,
                "auth": auth,
                "user_agent": (request.META.get("HTTP_USER_AGENT") or "")[:255],
            },
        )
        return Response({"status": "subscribed"}, status=status.HTTP_201_CREATED)

    @action(detail=False, methods=["post"], url_path="push-unsubscribe")
    def push_unsubscribe(self, request):
        endpoint = (request.data.get("endpoint") or "").strip()
        if endpoint:
            PushSubscription.objects.filter(
                user=request.user, endpoint=endpoint
            ).delete()
        return Response({"status": "unsubscribed"}, status=status.HTTP_200_OK)

    @action(detail=False, methods=["post"], url_path="broadcast")
    def broadcast(self, request):
        if not is_system_admin(request.user):
            raise PermissionDenied(
                "Sistem duyurusu yalnızca Sistem Yöneticisi tarafından gönderilebilir."
            )

        title = (request.data.get("title") or "").strip()
        message = (request.data.get("message") or "").strip()
        target_scope = (request.data.get("target_scope") or "all").strip().lower()
        link = (request.data.get("link") or "/dashboard").strip() or "/dashboard"
        institution_ids = request.data.get("institution_ids") or []

        if not title:
            raise ValidationError({"title": "Duyuru başlığı zorunludur."})
        if not message:
            raise ValidationError({"message": "Duyuru mesajı zorunludur."})

        institutions_qs = Institution.objects.filter(is_active=True)
        if target_scope == "selected":
            if not isinstance(institution_ids, list) or not institution_ids:
                raise ValidationError(
                    {"institution_ids": "En az bir kurum seçilmelidir."}
                )
            valid_ids = [
                int(item)
                for item in institution_ids
                if str(item).isdigit()
            ]
            if not valid_ids:
                raise ValidationError(
                    {"institution_ids": "Geçerli kurum seçimi yapılmadı."}
                )
            institutions_qs = institutions_qs.filter(pk__in=valid_ids)
        elif target_scope != "all":
            raise ValidationError(
                {"target_scope": "Hedef kapsam 'all' veya 'selected' olmalıdır."}
            )

        target_inst_ids = list(institutions_qs.values_list("id", flat=True))
        if not target_inst_ids:
            raise ValidationError(
                {"institution_ids": "Seçilen kapsamda aktif kurum bulunamadı."}
            )

        recipients = list(
            User.objects.filter(
                institution_id__in=target_inst_ids,
                is_active=True,
            )
            .exclude(pk=request.user.pk)
            .values_list("id", "institution_id")
        )
        Notification.objects.bulk_create(
            [
                Notification(
                    recipient_id=user_id,
                    institution_id=inst_id,
                    title=title,
                    message=message,
                    link=link,
                )
                for user_id, inst_id in recipients
            ]
        )
        send_web_push_to_users(
            [user_id for user_id, _ in recipients],
            title=title,
            body=message,
            url=link,
        )

        return Response(
            {
                "sent_count": len(recipients),
                "institution_count": len(target_inst_ids),
            },
            status=status.HTTP_201_CREATED,
        )
