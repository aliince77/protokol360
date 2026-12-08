from django.db.models import Prefetch
from rest_framework import filters, status, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.parsers import FormParser, MultiPartParser
from rest_framework.permissions import SAFE_METHODS
from rest_framework.response import Response

from apps.accounts.models import User
from apps.accounts.rbac import (
    CanManageInstitutions,
    INSTITUTION_ADMIN,
    INSTITUTION_SYSTEM_ADMIN,
    IsApplicationUser,
    get_application_role,
    is_system_admin,
)
from apps.auditlogs.exporters import build_tabular_export_response
from apps.institutions.api.serializers import (
    InstitutionSerializer,
    resize_institution_logo,
)
from apps.institutions.models import Institution


class InstitutionViewSet(viewsets.ModelViewSet):
    serializer_class = InstitutionSerializer
    queryset = Institution.objects.all()
    filter_backends = [filters.SearchFilter, filters.OrderingFilter]
    search_fields = ["name", "short_name", "email", "phone"]
    ordering_fields = ["name", "is_active", "created_at"]
    ordering = ["name"]

    def get_permissions(self):
        if self.action == "my_logo":
            return [IsApplicationUser()]
        if self.request.method in SAFE_METHODS:
            return [IsApplicationUser()]
        return [IsApplicationUser(), CanManageInstitutions()]

    @action(
        detail=False,
        methods=["post", "delete"],
        url_path="my-logo",
        parser_classes=[MultiPartParser, FormParser],
    )
    def my_logo(self, request):
        user = request.user
        role = get_application_role(user)
        if not is_system_admin(user) and role not in {
            INSTITUTION_ADMIN,
            INSTITUTION_SYSTEM_ADMIN,
        }:
            raise PermissionDenied(
                "Kurum logosunu yalnızca kurum yöneticisi güncelleyebilir."
            )
        if not user.institution_id:
            raise ValidationError({"detail": "Kullanıcıya atanmış kurum bulunamadı."})

        institution = user.institution
        if request.method == "DELETE":
            if institution.logo:
                institution.logo.delete(save=False)
                institution.logo = None
                institution.save(update_fields=["logo", "updated_at"])
            return Response({"institution_logo": None}, status=status.HTTP_200_OK)

        uploaded = request.FILES.get("logo")
        if not uploaded:
            raise ValidationError({"logo": "Lütfen bir logo dosyası seçin."})

        try:
            resized = resize_institution_logo(uploaded)
        except Exception as exc:
            raise ValidationError(
                {"logo": "Geçerli bir görsel dosyası yükleyin (PNG, JPG, WEBP)."}
            ) from exc

        if institution.logo:
            institution.logo.delete(save=False)
        institution.logo.save(resized.name, resized, save=True)
        return Response(
            {"institution_logo": request.build_absolute_uri(institution.logo.url)},
            status=status.HTTP_200_OK,
        )

    def get_queryset(self):
        queryset = super().get_queryset().prefetch_related(
            Prefetch(
                "users",
                queryset=User.objects.filter(
                    groups__name__in=[INSTITUTION_ADMIN, INSTITUTION_SYSTEM_ADMIN]
                )
                .prefetch_related("groups")
                .order_by("-is_active", "id")
                .distinct(),
                to_attr="prefetched_role_users",
            )
        )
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

    @action(
        detail=False,
        methods=["get"],
        url_path="export",
        permission_classes=[IsApplicationUser, CanManageInstitutions],
    )
    def export(self, request):
        institutions = self.filter_queryset(self.get_queryset())
        headers = ["Kurum Adı", "Kısa Ad", "Telefon", "E-posta", "Adres", "Durum"]
        rows = [
            [
                inst.name,
                inst.short_name or "",
                inst.phone or "",
                inst.email or "",
                inst.address or "",
                "Aktif" if inst.is_active else "Pasif",
            ]
            for inst in institutions
        ]
        return build_tabular_export_response(
            request,
            filename_stem="kurumlar",
            sheet_title="Kurumlar",
            headers=headers,
            rows=rows,
        )
