from rest_framework import filters, viewsets
from rest_framework.permissions import SAFE_METHODS

from apps.accounts.rbac import (
    CanManageInstitutions,
    IsApplicationUser,
    is_system_admin,
)
from apps.institutions.api.serializers import InstitutionSerializer
from apps.institutions.models import Institution


class InstitutionViewSet(viewsets.ModelViewSet):
    serializer_class = InstitutionSerializer
    queryset = Institution.objects.all()
    filter_backends = [filters.SearchFilter, filters.OrderingFilter]
    search_fields = ["name", "short_name", "email", "phone"]
    ordering_fields = ["name", "is_active", "created_at"]
    ordering = ["name"]

    def get_permissions(self):
        if self.request.method in SAFE_METHODS:
            return [IsApplicationUser()]
        return [IsApplicationUser(), CanManageInstitutions()]

    def get_queryset(self):
        queryset = super().get_queryset()
        if not is_system_admin(self.request.user):
            if not self.request.user.institution_id:
                return queryset.none()
            queryset = queryset.filter(pk=self.request.user.institution_id)

        is_active_param = self.request.query_params.get("is_active")
        if is_active_param in {"true", "false"}:
            queryset = queryset.filter(is_active=(is_active_param == "true"))

        return queryset

    def perform_destroy(self, instance):
        instance.is_active = False
        instance.save(update_fields=["is_active", "updated_at"])
