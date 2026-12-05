from rest_framework import viewsets
from rest_framework.exceptions import ValidationError
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.accounts.models import User
from apps.accounts.rbac import (
    CanManageUsers,
    INSTITUTION_ADMIN,
    IsApplicationUser,
    SYSTEM_ADMIN,
    get_application_role,
    is_system_admin,
)
from .serializers import UserManagementSerializer, UserSerializer


class MeAPIView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        serializer = UserSerializer(request.user)
        return Response(serializer.data)


class UserManagementViewSet(viewsets.ModelViewSet):
    serializer_class = UserManagementSerializer
    queryset = User.objects.select_related("institution").prefetch_related("groups").order_by("id")
    http_method_names = ["get", "post", "put", "patch", "delete", "head", "options"]

    def get_permissions(self):
        return [IsApplicationUser(), CanManageUsers()]

    def get_queryset(self):
        queryset = super().get_queryset()
        user = self.request.user
        if is_system_admin(user):
            return queryset
        if get_application_role(user) != INSTITUTION_ADMIN:
            return queryset.none()
        return (
            queryset.filter(institution_id=user.institution_id)
            .exclude(is_superuser=True)
            .exclude(groups__name=SYSTEM_ADMIN)
            .distinct()
        )

    def perform_destroy(self, instance):
        if instance.pk == self.request.user.pk:
            raise ValidationError(
                {"detail": "Kendi kullanıcı hesabınızı devre dışı bırakamazsınız."}
            )
        instance.is_active = False
        instance.save(update_fields=["is_active"])
