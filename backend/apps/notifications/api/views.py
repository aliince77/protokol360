from datetime import timedelta

from django.utils import timezone
from rest_framework import mixins, status, viewsets
from rest_framework.decorators import action
from rest_framework.response import Response

from apps.accounts.rbac import IsApplicationUser, scope_to_institution
from apps.meetings.models import Meeting
from apps.notifications.api.serializers import NotificationSerializer
from apps.notifications.models import Notification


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
