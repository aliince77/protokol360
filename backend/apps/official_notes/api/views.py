from django.utils import timezone
from rest_framework import filters, status, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import PermissionDenied
from rest_framework.permissions import SAFE_METHODS
from rest_framework.response import Response

from apps.accounts.models import User
from apps.accounts.rbac import (
    IsApplicationUser,
    can_manage_official_notes,
    is_system_admin,
    scope_to_institution,
)
from apps.notifications.models import Notification
from apps.notifications.push import send_web_push_to_users
from apps.official_notes.api.serializers import OfficialNoteSerializer
from apps.official_notes.models import OfficialNote


class OfficialNoteViewSet(viewsets.ModelViewSet):
    serializer_class = OfficialNoteSerializer
    queryset = OfficialNote.objects.select_related(
        "institution",
        "created_by",
        "related_contact",
        "related_meeting",
    ).all()
    filter_backends = [filters.SearchFilter, filters.OrderingFilter]
    search_fields = ["title", "content"]
    ordering_fields = [
        "is_resolved",
        "is_pinned",
        "priority",
        "remind_at",
        "created_at",
    ]
    ordering = ["is_resolved", "-is_pinned", "-priority", "-created_at"]

    def get_permissions(self):
        return [IsApplicationUser()]

    def _ensure_can_modify(self, note):
        if (
            not can_manage_official_notes(self.request.user)
            and note.created_by_id != self.request.user.pk
        ):
            raise PermissionDenied(
                "Yalnızca kendi oluşturduğunuz notları veya hatırlatmaları düzenleyebilirsiniz."
            )

    def update(self, request, *args, **kwargs):
        if not kwargs.get("partial", False):
            self._ensure_can_modify(self.get_object())
        return super().update(request, *args, **kwargs)

    def partial_update(self, request, *args, **kwargs):
        self._ensure_can_modify(self.get_object())
        return super().partial_update(request, *args, **kwargs)

    def perform_destroy(self, instance):
        self._ensure_can_modify(instance)
        instance.delete()

    def get_queryset(self):
        queryset = scope_to_institution(
            super().get_queryset(),
            self.request.user,
            "institution_id",
        )
        priority = self.request.query_params.get("priority")
        if priority in {"normal", "urgent"}:
            queryset = queryset.filter(priority=priority)

        is_pinned = self.request.query_params.get("is_pinned")
        if is_pinned in {"true", "false"}:
            queryset = queryset.filter(is_pinned=(is_pinned == "true"))

        is_resolved = self.request.query_params.get("is_resolved")
        if is_resolved in {"true", "false"}:
            queryset = queryset.filter(is_resolved=(is_resolved == "true"))

        return queryset

    def perform_create(self, serializer):
        if is_system_admin(self.request.user):
            note = serializer.save(created_by=self.request.user)
        else:
            note = serializer.save(
                created_by=self.request.user,
                institution=self.request.user.institution,
            )
        if note.institution_id:
            recipient_list = list(
                User.objects.filter(
                    institution_id=note.institution_id,
                    is_active=True,
                ).exclude(pk=self.request.user.pk)
            )
            if recipient_list:
                if note.priority == "urgent":
                    notif_title = "Acil Makam Notu"
                elif note.remind_at:
                    notif_title = "Yeni Hatırlatma Eklendi"
                else:
                    notif_title = "Yeni Not / Hatırlatma Eklendi"

                if note.remind_at:
                    local_dt = timezone.localtime(note.remind_at)
                    notif_message = (
                        f"{note.title} ({local_dt.strftime('%d.%m.%Y %H:%M')})"
                    )
                else:
                    notif_message = note.title

                Notification.objects.bulk_create(
                    [
                        Notification(
                            recipient=recipient,
                            institution=note.institution,
                            title=notif_title,
                            message=notif_message,
                            link="/official-notes",
                        )
                        for recipient in recipient_list
                    ]
                )
                send_web_push_to_users(
                    [recipient.id for recipient in recipient_list],
                    title=notif_title,
                    body=notif_message,
                    url="/official-notes",
                )

    @action(detail=True, methods=["post"], url_path="toggle-pin")
    def toggle_pin(self, request, pk=None):
        note = self.get_object()
        self._ensure_can_modify(note)
        note.is_pinned = not note.is_pinned
        note.save(update_fields=["is_pinned", "updated_at"])
        return Response(self.get_serializer(note).data, status=status.HTTP_200_OK)

    @action(detail=True, methods=["post"], url_path="toggle-resolve")
    def toggle_resolve(self, request, pk=None):
        note = self.get_object()
        self._ensure_can_modify(note)
        note.is_resolved = not note.is_resolved
        note.resolved_at = timezone.now() if note.is_resolved else None
        if note.is_resolved:
            raw_note = (request.data.get("resolution_note") or "").strip()
            note.resolution_note = raw_note[:255]
        else:
            note.resolution_note = ""
        note.save(
            update_fields=[
                "is_resolved",
                "resolved_at",
                "resolution_note",
                "updated_at",
            ]
        )
        return Response(self.get_serializer(note).data, status=status.HTTP_200_OK)
