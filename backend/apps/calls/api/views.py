from rest_framework import filters, status, viewsets
from rest_framework.decorators import action
from rest_framework.permissions import SAFE_METHODS
from rest_framework.response import Response

from apps.accounts.rbac import (
    CanManageCalls,
    IsApplicationUser,
    scope_to_institution,
)
from apps.calls.api.serializers import CallLogSerializer
from apps.calls.models import CallLog


class CallLogViewSet(viewsets.ModelViewSet):
    serializer_class = CallLogSerializer
    queryset = CallLog.objects.select_related("contact", "created_by").all()
    filter_backends = [filters.SearchFilter, filters.OrderingFilter]
    search_fields = [
        "subject",
        "note",
        "contact__first_name",
        "contact__last_name",
        "contact__mobile_phone",
        "contact__phone",
    ]
    ordering_fields = ["created_at", "callback_at", "status", "call_type"]
    ordering = ["-created_at"]

    def get_permissions(self):
        if self.request.method in SAFE_METHODS:
            return [IsApplicationUser()]
        return [IsApplicationUser(), CanManageCalls()]

    def get_queryset(self):
        queryset = scope_to_institution(
            super().get_queryset(),
            self.request.user,
            "contact__owner_institution_id",
        )
        call_type = self.request.query_params.get("call_type")
        if call_type:
            queryset = queryset.filter(call_type=call_type)

        status_param = self.request.query_params.get("status")
        if status_param:
            queryset = queryset.filter(status=status_param)

        contact_param = self.request.query_params.get("contact")
        if contact_param and contact_param.isdigit():
            queryset = queryset.filter(contact_id=int(contact_param))

        return queryset

    def perform_create(self, serializer):
        serializer.save(created_by=self.request.user)

    @action(detail=True, methods=["post"])
    def complete(self, request, pk=None):
        call_log = self.get_object()
        call_log.status = "completed"
        call_log.save(update_fields=["status"])
        return Response(self.get_serializer(call_log).data, status=status.HTTP_200_OK)
