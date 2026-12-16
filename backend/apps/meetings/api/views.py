from django.utils import timezone
from rest_framework import filters, status, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import ValidationError
from rest_framework.permissions import SAFE_METHODS
from rest_framework.response import Response

from apps.accounts.models import User
from apps.accounts.rbac import (
    CanManageMeetings,
    IsApplicationUser,
    is_system_admin,
    scope_to_institution,
)
from apps.meetings.models import Meeting, auto_complete_expired_meetings
from apps.meetings.api.serializers import MeetingSerializer
from apps.notifications.models import Notification
from apps.notifications.push import send_web_push_to_users


class MeetingViewSet(viewsets.ModelViewSet):
    serializer_class = MeetingSerializer
    queryset = (
        Meeting.objects.select_related("institution", "created_by")
        .prefetch_related("participants__contact")
        .all()
    )
    http_method_names = ["get", "post", "put", "patch", "head", "options"]
    filter_backends = [filters.SearchFilter, filters.OrderingFilter]
    search_fields = [
        "title",
        "location",
        "agenda",
        "notes",
        "institution__name",
    ]
    ordering_fields = ["meeting_date", "start_time", "status", "title"]
    ordering = ["meeting_date", "start_time"]

    def get_permissions(self):
        permissions = [IsApplicationUser()]
        if self.request.method not in SAFE_METHODS:
            permissions.append(CanManageMeetings())
        return permissions

    def get_queryset(self):
        auto_complete_expired_meetings()
        queryset = scope_to_institution(
            super().get_queryset(),
            self.request.user,
            "institution_id",
        )
        entry_type = self.request.query_params.get("entry_type")
        if entry_type in {"meeting", "event"}:
            queryset = queryset.filter(entry_type=entry_type)
        status_param = self.request.query_params.get("status")
        if status_param == "active":
            queryset = queryset.filter(status__in=["planned", "in_progress"])
        elif status_param in {"planned", "in_progress", "completed", "cancelled"}:
            queryset = queryset.filter(status=status_param)
            if status_param == "completed" and not self.request.query_params.get("ordering"):
                queryset = queryset.order_by("-meeting_date", "-start_time")
        return queryset

    def perform_create(self, serializer):
        if is_system_admin(self.request.user):
            meeting = serializer.save(created_by=self.request.user)
        else:
            meeting = serializer.save(
                created_by=self.request.user,
                institution=self.request.user.institution,
            )
        if meeting.institution_id:
            recipients = list(
                User.objects.filter(
                    institution_id=meeting.institution_id,
                    is_active=True,
                ).exclude(pk=self.request.user.pk)
            )
            if recipients:
                local_dt = timezone.localtime(meeting.start_time)
                label = "Etkinlik" if meeting.entry_type == "event" else "Toplantı"
                title = f"Yeni {label} Eklendi"
                message = f"{meeting.title} ({local_dt.strftime('%d.%m.%Y %H:%M')})"
                Notification.objects.bulk_create(
                    [
                        Notification(
                            recipient=recipient,
                            institution=meeting.institution,
                            title=title,
                            message=message,
                            link="/meetings",
                        )
                        for recipient in recipients
                    ]
                )
                send_web_push_to_users(
                    [recipient.id for recipient in recipients],
                    title=title,
                    body=message,
                    url="/meetings",
                )

    @action(detail=True, methods=["post"])
    def cancel(self, request, pk=None):
        meeting = self.get_object()
        if meeting.status in {"completed", "cancelled"}:
            raise ValidationError(
                {"status": "Tamamlanmış veya iptal edilmiş toplantı iptal edilemez."}
            )

        meeting.status = "cancelled"
        meeting.save(update_fields=["status", "updated_at"])
        return Response(self.get_serializer(meeting).data, status=status.HTTP_200_OK)

    @action(detail=False, methods=["get"])
    def locations(self, request):
        values = (
            self.get_queryset()
            .exclude(location__isnull=True)
            .exclude(location="")
            .values_list("location", flat=True)
            .distinct()
            .order_by("location")
        )
        return Response(list(values))
