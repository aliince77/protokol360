from django.db import transaction
from django.db.models import Prefetch
from django.utils import timezone
from rest_framework import filters, mixins, status, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.parsers import FormParser, MultiPartParser
from rest_framework.permissions import AllowAny, SAFE_METHODS
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView

from apps.accounts.models import User
from apps.accounts.rbac import (
    CanManageInstitutions,
    INSTITUTION_ADMIN,
    INSTITUTION_SYSTEM_ADMIN,
    IsApplicationUser,
    SYSTEM_ADMIN,
    get_application_role,
    is_system_admin,
)
from apps.auditlogs.exporters import build_tabular_export_response
from apps.institutions.api.serializers import (
    InstitutionRequestSerializer,
    InstitutionSerializer,
    PublicInstitutionRequestSerializer,
    provision_institution_user,
    resize_institution_logo,
)
from apps.institutions.models import Institution, InstitutionRequest
from apps.notifications.models import Notification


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


class PublicInstitutionRequestCreateView(APIView):
    authentication_classes = []
    permission_classes = [AllowAny]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "auth"

    def post(self, request):
        serializer = PublicInstitutionRequestSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        req_obj = serializer.save()

        sys_admins = list(
            User.objects.filter(groups__name=SYSTEM_ADMIN, is_active=True)
            .values_list("id", flat=True)
            .distinct()
        )
        if sys_admins:
            Notification.objects.bulk_create(
                [
                    Notification(
                        recipient_id=uid,
                        title="Yeni Kurum / Üyelik Talebi",
                        message=(
                            f"{req_obj.organization_name} ({req_obj.contact_first_name} "
                            f"{req_obj.contact_last_name}) kullanım başvurusu yaptı."
                        ),
                        link="/institutions",
                    )
                    for uid in sys_admins
                ]
            )

        return Response(serializer.data, status=status.HTTP_201_CREATED)


class InstitutionRequestViewSet(
    mixins.ListModelMixin,
    mixins.RetrieveModelMixin,
    viewsets.GenericViewSet,
):
    serializer_class = InstitutionRequestSerializer
    queryset = InstitutionRequest.objects.select_related(
        "created_institution", "reviewed_by"
    ).all()

    def get_permissions(self):
        return [IsApplicationUser(), CanManageInstitutions()]

    def get_queryset(self):
        queryset = super().get_queryset()
        status_param = (self.request.query_params.get("status") or "").strip().lower()
        if status_param in {"pending", "approved", "rejected"}:
            queryset = queryset.filter(status=status_param)
        return queryset

    @action(detail=True, methods=["post"])
    @transaction.atomic
    def approve(self, request, pk=None):
        req_obj = self.get_object()
        if req_obj.status != "pending":
            raise ValidationError(
                {"status": "Yalnızca beklemedeki başvurular onaylanabilir."}
            )
        if Institution.objects.filter(name=req_obj.organization_name).exists():
            raise ValidationError(
                {"organization_name": "Bu kurum adı sistemde zaten kayıtlı."}
            )
        if User.objects.filter(username=req_obj.contact_email).exists():
            raise ValidationError(
                {"contact_email": "Bu yönetici e-postası sistemde zaten kayıtlı."}
            )

        institution = Institution.objects.create(
            name=req_obj.organization_name,
            short_name=req_obj.short_name,
            phone=req_obj.phone,
            landline_1=req_obj.landline,
            email=req_obj.organization_email,
            address=req_obj.address,
            is_active=True,
        )
        email_warnings = provision_institution_user(
            institution=institution,
            email=req_obj.contact_email,
            first_name=req_obj.contact_first_name,
            last_name=req_obj.contact_last_name,
            title=req_obj.contact_title,
            phone=req_obj.contact_phone,
            raw_password="",
            role=INSTITUTION_ADMIN,
        )

        req_obj.status = "approved"
        req_obj.created_institution = institution
        req_obj.reviewed_by = request.user
        req_obj.reviewed_at = timezone.now()
        req_obj.save(
            update_fields=[
                "status",
                "created_institution",
                "reviewed_by",
                "reviewed_at",
                "updated_at",
            ]
        )
        data = self.get_serializer(req_obj).data
        if email_warnings:
            data["email_warnings"] = email_warnings
        return Response(data, status=status.HTTP_200_OK)

    @action(detail=True, methods=["post"])
    def reject(self, request, pk=None):
        req_obj = self.get_object()
        if req_obj.status != "pending":
            raise ValidationError(
                {"status": "Yalnızca beklemedeki başvurular reddedilebilir."}
            )
        reason = (request.data.get("rejection_reason") or "").strip()
        req_obj.status = "rejected"
        req_obj.rejection_reason = reason
        req_obj.reviewed_by = request.user
        req_obj.reviewed_at = timezone.now()
        req_obj.save(
            update_fields=[
                "status",
                "rejection_reason",
                "reviewed_by",
                "reviewed_at",
                "updated_at",
            ]
        )
        return Response(self.get_serializer(req_obj).data, status=status.HTTP_200_OK)
