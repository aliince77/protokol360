from django.utils import timezone
from rest_framework import filters, status, viewsets
from rest_framework.decorators import action
from rest_framework.permissions import SAFE_METHODS
from rest_framework.response import Response

from apps.accounts.rbac import (
    CanManageOfficialNotes,
    IsApplicationUser,
    is_system_admin,
    scope_to_institution,
)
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
        if self.request.method in SAFE_METHODS:
            return [IsApplicationUser()]
        return [IsApplicationUser(), CanManageOfficialNotes()]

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
            serializer.save(created_by=self.request.user)
        else:
            serializer.save(
                created_by=self.request.user,
                institution=self.request.user.institution,
            )

    @action(detail=True, methods=["post"], url_path="toggle-pin")
    def toggle_pin(self, request, pk=None):
        note = self.get_object()
        note.is_pinned = not note.is_pinned
        note.save(update_fields=["is_pinned", "updated_at"])
        return Response(self.get_serializer(note).data, status=status.HTTP_200_OK)

    @action(detail=True, methods=["post"], url_path="toggle-resolve")
    def toggle_resolve(self, request, pk=None):
        note = self.get_object()
        note.is_resolved = not note.is_resolved
        note.resolved_at = timezone.now() if note.is_resolved else None
        note.save(update_fields=["is_resolved", "resolved_at", "updated_at"])
        return Response(self.get_serializer(note).data, status=status.HTTP_200_OK)
