from django.db.models import Q
from rest_framework import filters, status, viewsets
from rest_framework.decorators import action
from rest_framework.permissions import SAFE_METHODS
from rest_framework.response import Response

from apps.accounts.rbac import (
    CanManageAgendas,
    IsApplicationUser,
    get_application_role,
    is_system_admin,
)
from apps.agendas.api.serializers import AgendaItemSerializer
from apps.agendas.models import AgendaItem


class AgendaItemViewSet(viewsets.ModelViewSet):
    serializer_class = AgendaItemSerializer
    queryset = AgendaItem.objects.select_related(
        "owner_institution", "meeting"
    ).all()
    filter_backends = [filters.SearchFilter, filters.OrderingFilter]
    search_fields = ["title", "description"]
    ordering_fields = ["start_datetime", "priority", "completed"]
    ordering = ["start_datetime"]

    def get_permissions(self):
        if self.request.method in SAFE_METHODS:
            return [IsApplicationUser()]
        return [IsApplicationUser(), CanManageAgendas()]

    def get_queryset(self):
        queryset = super().get_queryset()
        user = self.request.user
        if not is_system_admin(user):
            role = get_application_role(user)
            if role is None or not user.institution_id:
                return queryset.none()
            institution_id = user.institution_id
            queryset = queryset.filter(
                Q(owner_institution_id=institution_id)
                | Q(
                    owner_institution__isnull=True,
                    meeting__institution_id=institution_id,
                )
            )

        start_date = self.request.query_params.get("start_date")
        if start_date:
            queryset = queryset.filter(start_datetime__date__gte=start_date)

        end_date = self.request.query_params.get("end_date")
        if end_date:
            queryset = queryset.filter(start_datetime__date__lte=end_date)

        completed_param = self.request.query_params.get("completed")
        if completed_param in {"true", "false"}:
            queryset = queryset.filter(completed=(completed_param == "true"))

        return queryset

    @action(detail=True, methods=["post"])
    def toggle(self, request, pk=None):
        item = self.get_object()
        item.completed = not item.completed
        item.save(update_fields=["completed", "updated_at"])
        return Response(self.get_serializer(item).data, status=status.HTTP_200_OK)
