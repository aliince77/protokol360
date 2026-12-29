from datetime import timedelta
import logging

from django.conf import settings
from django.core.mail import send_mail
from django.db import transaction
from django.db.models import Avg, Count, DateTimeField, F, IntegerField, Max, OuterRef, Prefetch, Q, Subquery
from django.db.models.functions import Coalesce
from django.utils import timezone
from rest_framework import filters, mixins, status, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.permissions import AllowAny, SAFE_METHODS
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView

from apps.accounts.emails import (
    PUBLIC_SITE_URL,
    get_admin_notification_emails,
    send_protokol360_email,
)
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
    PlatformReviewSerializer,
    PublicInstitutionRequestSerializer,
    SupportFeedbackSerializer,
    provision_institution_user,
    resize_institution_logo,
)
from apps.institutions.models import (
    Institution,
    InstitutionRequest,
    PlatformReview,
    SupportFeedback,
)
from apps.contacts.models import Contact
from apps.meetings.models import Meeting
from apps.notifications.models import Notification
from apps.notifications.push import send_web_push_to_users
from apps.official_notes.models import OfficialNote
from apps.tasks.models import Task
from apps.visits.models import Visit

logger = logging.getLogger(__name__)


class InstitutionViewSet(viewsets.ModelViewSet):
    serializer_class = InstitutionSerializer
    queryset = Institution.objects.all()
    filter_backends = [filters.SearchFilter, filters.OrderingFilter]
    search_fields = ["name", "short_name", "email", "phone"]
    ordering_fields = ["name", "is_active", "created_at"]
    ordering = ["name"]

    def get_permissions(self):
        if self.action in {"my_logo", "my_reference_permission"}:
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

    @action(
        detail=False,
        methods=["patch"],
        url_path="my-reference-permission",
    )
    def my_reference_permission(self, request):
        user = request.user
        role = get_application_role(user)
        if not is_system_admin(user) and role not in {
            INSTITUTION_ADMIN,
            INSTITUTION_SYSTEM_ADMIN,
        }:
            raise PermissionDenied(
                "Kurum referans iznini yalnızca kurum yöneticisi güncelleyebilir."
            )
        if not user.institution_id:
            raise ValidationError({"detail": "Kullanıcıya atanmış kurum bulunamadı."})

        raw_value = request.data.get("allow_public_reference")
        if not isinstance(raw_value, bool):
            raise ValidationError(
                {"allow_public_reference": "Geçerli bir izin değeri (true/false) gönderin."}
            )

        institution = user.institution
        institution.allow_public_reference = raw_value
        institution.save(update_fields=["allow_public_reference", "updated_at"])
        return Response(
            {"allow_public_reference": institution.allow_public_reference},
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

        institution_type_param = (
            self.request.query_params.get("institution_type") or ""
        ).strip()
        if institution_type_param in {"institution", "company", "individual"}:
            queryset = queryset.filter(institution_type=institution_type_param)

        exclude_individual = (
            self.request.query_params.get("exclude_individual") or ""
        ).strip().lower()
        if exclude_individual in {"true", "1"}:
            queryset = queryset.exclude(institution_type="individual")

        if is_system_admin(self.request.user):
            queryset = queryset.annotate(
                active_users_count=Coalesce(
                    Subquery(
                        User.objects.filter(
                            institution_id=OuterRef("pk"), is_active=True
                        )
                        .order_by()
                        .values("institution_id")
                        .annotate(c=Count("id"))
                        .values("c")[:1],
                        output_field=IntegerField(),
                    ),
                    0,
                ),
                last_seen_max=Subquery(
                    User.objects.filter(institution_id=OuterRef("pk"))
                    .order_by()
                    .values("institution_id")
                    .annotate(m=Max("last_seen_at"))
                    .values("m")[:1],
                    output_field=DateTimeField(),
                ),
                last_login_max=Subquery(
                    User.objects.filter(institution_id=OuterRef("pk"))
                    .order_by()
                    .values("institution_id")
                    .annotate(m=Max("last_login"))
                    .values("m")[:1],
                    output_field=DateTimeField(),
                ),
                meetings_count=Coalesce(
                    Subquery(
                        Meeting.objects.filter(institution_id=OuterRef("pk"))
                        .order_by()
                        .values("institution_id")
                        .annotate(c=Count("id"))
                        .values("c")[:1],
                        output_field=IntegerField(),
                    ),
                    0,
                ),
                tasks_count=Coalesce(
                    Subquery(
                        Task.objects.filter(institution_id=OuterRef("pk"))
                        .order_by()
                        .values("institution_id")
                        .annotate(c=Count("id"))
                        .values("c")[:1],
                        output_field=IntegerField(),
                    ),
                    0,
                ),
                notes_count=Coalesce(
                    Subquery(
                        OfficialNote.objects.filter(institution_id=OuterRef("pk"))
                        .order_by()
                        .values("institution_id")
                        .annotate(c=Count("id"))
                        .values("c")[:1],
                        output_field=IntegerField(),
                    ),
                    0,
                ),
                visits_count=Coalesce(
                    Subquery(
                        Visit.objects.filter(institution_id=OuterRef("pk"))
                        .order_by()
                        .values("institution_id")
                        .annotate(c=Count("id"))
                        .values("c")[:1],
                        output_field=IntegerField(),
                    ),
                    0,
                ),
                contacts_count=Coalesce(
                    Subquery(
                        Contact.objects.filter(owner_institution_id=OuterRef("pk"))
                        .order_by()
                        .values("owner_institution_id")
                        .annotate(c=Count("id"))
                        .values("c")[:1],
                        output_field=IntegerField(),
                    ),
                    0,
                ),
            ).annotate(
                effective_last_activity=Coalesce("last_seen_max", "last_login_max"),
                records_count=(
                    F("meetings_count")
                    + F("tasks_count")
                    + F("notes_count")
                    + F("visits_count")
                    + F("contacts_count")
                ),
            )

            usage_status_param = (
                self.request.query_params.get("usage_status") or ""
            ).strip()
            now = timezone.now()
            seven_days_ago = now - timedelta(days=7)
            thirty_days_ago = now - timedelta(days=30)
            if usage_status_param == "active":
                queryset = queryset.filter(
                    effective_last_activity__gte=seven_days_ago,
                    records_count__gt=0,
                )
            elif usage_status_param == "low":
                queryset = queryset.filter(
                    effective_last_activity__gte=thirty_days_ago,
                ).exclude(
                    effective_last_activity__gte=seven_days_ago,
                    records_count__gt=0,
                )
            elif usage_status_param == "inactive":
                queryset = queryset.filter(
                    Q(effective_last_activity__isnull=True)
                    | Q(effective_last_activity__lt=thirty_days_ago)
                )

        return queryset

    def perform_destroy(self, instance):
        instance.is_active = False
        instance.save(update_fields=["is_active", "updated_at"])

    @action(
        detail=True,
        methods=["post"],
        url_path="send-outreach",
        permission_classes=[IsApplicationUser, CanManageInstitutions],
    )
    def send_outreach(self, request, pk=None):
        institution = self.get_object()
        subject = (request.data.get("subject") or "").strip()
        message = (request.data.get("message") or "").strip()
        send_email_flag = bool(request.data.get("send_email", True))
        send_notification_flag = bool(request.data.get("send_notification", True))

        if not subject:
            raise ValidationError({"subject": "Konu başlığı zorunludur."})
        if not message:
            raise ValidationError({"message": "Mesaj içeriği zorunludur."})

        admin_users = list(
            User.objects.filter(
                institution=institution,
                is_active=True,
                groups__name__in=[INSTITUTION_ADMIN, INSTITUTION_SYSTEM_ADMIN],
            ).distinct()
        )
        recipient_emails = list(
            dict.fromkeys(
                [u.email.strip() for u in admin_users if (u.email or "").strip()]
            )
        )
        if not recipient_emails and (institution.email or "").strip():
            recipient_emails = [institution.email.strip()]

        emailed_count = 0
        if send_email_flag and recipient_emails:
            try:
                send_protokol360_email(
                    subject=f"Protokol360 Destek: {subject}",
                    recipient_list=recipient_emails,
                    plain_text=(
                        f"{message}\n\n"
                        f"Kurum: {institution.name}\n"
                        f"Platform: {PUBLIC_SITE_URL}/help\n"
                        "Destek için bu e-postayı yanıtlayabilir veya uygulama içi Yardım & Kılavuz bölümünü inceleyebilirsiniz."
                    ),
                    badge="Kurumsal Destek",
                    title=subject,
                    greeting=f"Sayın {institution.name} Yetkilisi,",
                    paragraphs=[
                        p.strip() for p in message.splitlines() if p.strip()
                    ]
                    or [message],
                    details=[("Kurum", institution.name)],
                    cta_label="Yardım & Kılavuzu Aç",
                    cta_url=f"{PUBLIC_SITE_URL}/help",
                )
                emailed_count = len(recipient_emails)
            except Exception:
                logger.exception(
                    "Failed to send outreach email to institution %s",
                    institution.id,
                )

        notified_count = 0
        if send_notification_flag and admin_users:
            notifications = [
                Notification(
                    institution=institution,
                    recipient=u,
                    title=subject[:180],
                    message=message[:500],
                    link="/help",
                )
                for u in admin_users
            ]
            Notification.objects.bulk_create(notifications)
            notified_count = len(notifications)
            try:
                send_web_push_to_users(
                    [u.id for u in admin_users],
                    title=subject[:100],
                    body=message[:180],
                    url="/help",
                )
            except Exception:
                logger.exception(
                    "Failed to send outreach web push for institution %s",
                    institution.id,
                )

        institution.last_outreach_at = timezone.now()
        institution.save(update_fields=["last_outreach_at", "updated_at"])
        return Response(
            {
                "ok": True,
                "last_outreach_at": institution.last_outreach_at,
                "emailed_count": emailed_count,
                "notified_count": notified_count,
                "recipient_emails": recipient_emails,
            },
            status=status.HTTP_200_OK,
        )

    @action(detail=False, methods=["get"], url_path="stats")
    def stats(self, request):
        inst_qs = Institution.objects.all()
        counts = inst_qs.aggregate(
            total_institutions=Count("id"),
            active_institutions=Count("id", filter=Q(is_active=True)),
            inactive_institutions=Count("id", filter=Q(is_active=False)),
            public_count=Count(
                "id", filter=Q(is_active=True, institution_type="institution")
            ),
            private_count=Count(
                "id", filter=Q(is_active=True, institution_type="company")
            ),
            personal_count=Count(
                "id", filter=Q(is_active=True, institution_type="individual")
            ),
        )
        pending_requests = InstitutionRequest.objects.filter(status="pending").count()
        total_users = (
            User.objects.filter(is_active=True).exclude(is_superuser=True).count()
        )
        review_counts = PlatformReview.objects.aggregate(
            total_reviews=Count("id"),
            published_reviews=Count("id", filter=Q(is_published=True)),
        )
        return Response(
            {
                **counts,
                "pending_requests": pending_requests,
                "total_users": total_users,
                **review_counts,
            }
        )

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
    throttle_scope = "public_request"

    def post(self, request):
        serializer = PublicInstitutionRequestSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        req_obj = serializer.save()

        sys_admins = list(
            User.objects.filter(
                Q(groups__name=SYSTEM_ADMIN) | Q(is_superuser=True),
                is_active=True,
            )
            .values_list("id", "email")
            .distinct()
        )
        sys_admin_ids = [uid for uid, _ in sys_admins]
        if sys_admin_ids:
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
                    for uid in sys_admin_ids
                ]
            )
            send_web_push_to_users(
                sys_admin_ids,
                title="Yeni Kurum / Üyelik Talebi",
                body=(
                    f"{req_obj.organization_name} ({req_obj.contact_first_name} "
                    f"{req_obj.contact_last_name}) kullanım başvurusu yaptı."
                ),
                url="/institutions",
            )

        from_email = getattr(
            settings, "DEFAULT_FROM_EMAIL", "noreply@protokol360.local"
        )
        applicant_recipients = [req_obj.contact_email]
        if (
            req_obj.organization_email
            and req_obj.organization_email.lower() != req_obj.contact_email.lower()
        ):
            applicant_recipients.append(req_obj.organization_email)

        is_individual = req_obj.applicant_type == "individual"
        applicant_full_name = (
            f"{req_obj.contact_first_name} {req_obj.contact_last_name}".strip()
        )

        try:
            send_protokol360_email(
                subject=(
                    "Protokol360 Bireysel Kullanım Başvurunuz Alındı"
                    if is_individual
                    else "Protokol360 Kullanım Başvurunuz Alındı"
                ),
                recipient_list=applicant_recipients,
                plain_text=(
                    (
                        f"Sayın {applicant_full_name},\n\n"
                        "Protokol360 bireysel kullanım başvurunuz başarıyla alınmıştır.\n\n"
                        "Başvurunuz Sistem Yöneticimiz tarafından en kısa sürede incelenip "
                        "onaylanarak kullanıma açılacak ve giriş bilgileriniz yine bu e-posta "
                        "adresi üzerinden tarafınıza iletilecektir.\n\n"
                        "İlginiz ve güveniniz için teşekkür eder, iyi çalışmalar dileriz.\n\n"
                        "Protokol360 Destek Ekibi"
                    )
                    if is_individual
                    else (
                        f"Sayın {applicant_full_name},\n\n"
                        f"{req_obj.organization_name} adına Protokol360 Kurumsal Yönetim Platformu "
                        "üyelik başvurunuz başarıyla alınmıştır.\n\n"
                        "Başvurunuz Sistem Yöneticimiz tarafından en kısa sürede incelenip "
                        "onaylanarak kullanıma açılacak ve giriş bilgileriniz yine bu e-posta "
                        "adresi üzerinden tarafınıza iletilecektir.\n\n"
                        "İlginiz ve güveniniz için teşekkür eder, iyi çalışmalar dileriz.\n\n"
                        "Protokol360 Destek Ekibi"
                    )
                ),
                badge="Başvurunuz Alındı",
                title=(
                    "Bireysel Kullanım Başvurunuz İçin Teşekkür Ederiz"
                    if is_individual
                    else "Kurumsal Kullanım Başvurunuz İçin Teşekkür Ederiz"
                ),
                greeting=f"Sayın {applicant_full_name},",
                paragraphs=(
                    [
                        "Protokol360 Platformu için bireysel kullanım başvurunuz başarıyla alınmıştır.",
                        "Başvurunuz Sistem Yöneticimiz tarafından en kısa sürede incelenerek onaylanacak ve hesabınız kullanıma açıldığında giriş bilgileriniz yine bu e-posta adresinize iletilecektir.",
                        "İş ve zaman yönetiminizde Protokol360'ı tercih ettiğiniz için teşekkür eder, iyi çalışmalar dileriz.",
                    ]
                    if is_individual
                    else [
                        f"{req_obj.organization_name} adına Protokol360 Kurumsal Protokol, Görev ve İletişim Platformu üyelik başvurunuz başarıyla alınmıştır.",
                        "Başvurunuz Sistem Yöneticimiz tarafından en kısa sürede incelenerek onaylanacak ve hesabınız kullanıma açıldığında giriş bilgileriniz yine bu e-posta adresinize iletilecektir.",
                        "Kurumsal iş süreçlerinizde Protokol360'ı tercih ettiğiniz için teşekkür eder, iyi çalışmalar dileriz.",
                    ]
                ),
                details=(
                    [
                        ("Başvuran", applicant_full_name),
                        ("Başvuru Türü", req_obj.get_applicant_type_display()),
                        ("İletişim E-posta", req_obj.contact_email),
                        ("Durum", "İnceleme Bekliyor"),
                    ]
                    if is_individual
                    else [
                        ("Kurum / Başvuran", req_obj.organization_name),
                        ("Başvuru Türü", req_obj.get_applicant_type_display()),
                        ("Yetkili Kişi", applicant_full_name),
                        ("İletişim E-posta", req_obj.contact_email),
                        ("Durum", "İnceleme Bekliyor"),
                    ]
                ),
                notice="Başvurunuz onaylandığında geçici şifreniz ve sisteme giriş bağlantınız otomatik olarak gönderilecektir.",
                cta_label="Protokol360'ı Ziyaret Et →",
                cta_url=PUBLIC_SITE_URL,
            )
        except Exception as exc:
            logger.warning("Başvuru teşekkür e-postası gönderilemedi: %s", exc)

        admin_emails = get_admin_notification_emails(
            extra_emails=[email for _, email in sys_admins if email]
        )

        if admin_emails:
            try:
                send_protokol360_email(
                    subject=f"Yeni Başvuru: {req_obj.organization_name}",
                    recipient_list=admin_emails,
                    plain_text=(
                        "Protokol360 sistemine yeni bir üyelik / kullanım başvurusu geldi.\n\n"
                        f"Kurum / Başvuran: {req_obj.organization_name}\n"
                        f"Başvuru Türü: {req_obj.get_applicant_type_display()}\n"
                        f"Yetkili: {req_obj.contact_first_name} {req_obj.contact_last_name}"
                        f"{f' ({req_obj.contact_title})' if req_obj.contact_title else ''}\n"
                        f"Yetkili Telefon: {req_obj.contact_phone}\n"
                        f"Yetkili E-posta: {req_obj.contact_email}\n"
                        f"Kurum Telefon: {req_obj.phone or '-'}\n"
                        f"Kurum E-posta: {req_obj.organization_email or '-'}\n"
                        f"Notlar: {req_obj.notes or '-'}\n\n"
                        "Başvuruyu incelemek ve onaylamak için Sistem Yönetimi → Kurumlar "
                        "ekranını açabilirsiniz."
                    ),
                    badge="Yeni Başvuru",
                    title=f"Yeni Üyelik Talebi: {req_obj.organization_name}",
                    greeting="Sayın Sistem Yöneticisi,",
                    paragraphs=[
                        "Protokol360 tanıtım sayfası üzerinden yeni bir kurumsal / bireysel kullanım başvurusu alındı.",
                    ],
                    details=[
                        ("Kurum / Başvuran", req_obj.organization_name),
                        ("Başvuru Türü", req_obj.get_applicant_type_display()),
                        (
                            "Yetkili Kişi",
                            f"{req_obj.contact_first_name} {req_obj.contact_last_name}"
                            + (
                                f" ({req_obj.contact_title})"
                                if req_obj.contact_title
                                else ""
                            ),
                        ),
                        ("Yetkili Telefon", req_obj.contact_phone),
                        ("Yetkili E-posta", req_obj.contact_email),
                        ("Kurum Telefon", req_obj.phone or "—"),
                        ("Kurum E-posta", req_obj.organization_email or "—"),
                        ("Başvuru Notu", req_obj.notes or "—"),
                    ],
                    cta_label="Başvuruyu İncele ve Onayla →",
                    cta_url=f"{PUBLIC_SITE_URL}/institutions",
                )
            except Exception as exc:
                logger.warning("Sistem admin başvuru e-postası gönderilemedi: %s", exc)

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
            institution_type=req_obj.applicant_type,
            phone=req_obj.phone,
            landline_1=req_obj.landline,
            email=req_obj.organization_email,
            website=req_obj.website,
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


class PublicShowcaseAPIView(APIView):
    authentication_classes = []
    permission_classes = [AllowAny]

    def get(self, request):
        inst_counts = Institution.objects.aggregate(
            active_institutions=Count("id", filter=Q(is_active=True)),
            public_count=Count(
                "id", filter=Q(is_active=True, institution_type="institution")
            ),
            private_count=Count(
                "id", filter=Q(is_active=True, institution_type="company")
            ),
            personal_count=Count(
                "id", filter=Q(is_active=True, institution_type="individual")
            ),
        )
        total_users = (
            User.objects.filter(is_active=True).exclude(is_superuser=True).count()
        )
        published_qs = PlatformReview.objects.select_related(
            "author", "institution"
        ).filter(is_published=True)
        rating_agg = published_qs.aggregate(
            average_rating=Avg("rating"),
            review_count=Count("id"),
        )
        reference_institutions = list(
            Institution.objects.filter(is_active=True, allow_public_reference=True)
            .exclude(institution_type="individual")
            .order_by("name")
            .values("id", "name", "short_name", "institution_type")[:12]
        )
        reviews_data = PlatformReviewSerializer(published_qs[:9], many=True).data

        return Response(
            {
                "stats": {
                    **inst_counts,
                    "total_users": total_users,
                    "average_rating": round(rating_agg["average_rating"] or 0, 1),
                    "review_count": rating_agg["review_count"] or 0,
                },
                "reviews": reviews_data,
                "reference_institutions": reference_institutions,
            }
        )


class PlatformReviewViewSet(viewsets.ModelViewSet):
    serializer_class = PlatformReviewSerializer
    permission_classes = [IsApplicationUser]
    pagination_class = None

    def get_queryset(self):
        qs = PlatformReview.objects.select_related("author", "institution").all()
        if is_system_admin(self.request.user):
            return qs
        return qs.filter(Q(is_published=True) | Q(author=self.request.user))

    def perform_create(self, serializer):
        review = serializer.save(
            author=self.request.user,
            institution=self.request.user.institution,
            is_published=False,
        )
        sys_admin_ids = list(
            User.objects.filter(
                Q(groups__name=SYSTEM_ADMIN) | Q(is_superuser=True),
                is_active=True,
            )
            .exclude(pk=self.request.user.pk)
            .values_list("id", flat=True)
            .distinct()
        )
        if sys_admin_ids:
            author_name = (
                self.request.user.get_full_name() or self.request.user.username
            )
            Notification.objects.bulk_create(
                [
                    Notification(
                        recipient_id=uid,
                        title=f"Yeni Değerlendirme ({review.rating}★)",
                        message=f"{author_name}: {review.comment[:120]}",
                        link="/institutions",
                    )
                    for uid in sys_admin_ids
                ]
            )

    def perform_update(self, serializer):
        instance = self.get_object()
        if is_system_admin(self.request.user):
            serializer.save()
            return
        if instance.author_id != self.request.user.pk:
            raise PermissionDenied(
                "Yalnızca kendi değerlendirmenizi düzenleyebilirsiniz."
            )
        serializer.save(is_published=False)

    def perform_destroy(self, instance):
        if (
            is_system_admin(self.request.user)
            or instance.author_id == self.request.user.pk
        ):
            instance.delete()
            return
        raise PermissionDenied("Bu değerlendirmeyi silme yetkiniz yok.")


class SupportFeedbackViewSet(viewsets.ModelViewSet):
    serializer_class = SupportFeedbackSerializer
    permission_classes = [IsApplicationUser]
    parser_classes = [MultiPartParser, FormParser, JSONParser]
    pagination_class = None

    def get_queryset(self):
        qs = SupportFeedback.objects.select_related("author", "institution").all()
        if is_system_admin(self.request.user):
            return qs
        return qs.filter(author=self.request.user)

    def perform_create(self, serializer):
        feedback = serializer.save(
            author=self.request.user,
            institution=self.request.user.institution,
            status=SupportFeedback.STATUS_NEW,
            admin_note="",
        )
        sys_admin_ids = list(
            User.objects.filter(
                Q(groups__name=SYSTEM_ADMIN) | Q(is_superuser=True),
                is_active=True,
            )
            .exclude(pk=self.request.user.pk)
            .values_list("id", flat=True)
            .distinct()
        )
        if sys_admin_ids:
            author_name = (
                self.request.user.get_full_name() or self.request.user.username
            )
            title = f"Yeni {feedback.get_feedback_type_display()}: {feedback.subject[:80]}"
            body = f"{author_name}: {feedback.description[:120]}"
            Notification.objects.bulk_create(
                [
                    Notification(
                        recipient_id=uid,
                        title=title,
                        message=body,
                        link="/institutions",
                    )
                    for uid in sys_admin_ids
                ]
            )
            send_web_push_to_users(
                sys_admin_ids,
                title=title,
                body=body,
                url="/institutions",
            )

    def perform_update(self, serializer):
        if not is_system_admin(self.request.user):
            raise PermissionDenied(
                "Geri bildirim durumunu yalnızca Sistem Yöneticisi güncelleyebilir."
            )
        prev_status = serializer.instance.status
        prev_note = (serializer.instance.admin_note or "").strip()
        feedback = serializer.save()
        next_note = (feedback.admin_note or "").strip()

        status_changed = feedback.status != prev_status
        note_changed = bool(next_note) and next_note != prev_note

        if (status_changed or note_changed) and feedback.author_id != self.request.user.pk:
            status_label = feedback.get_status_display()
            title = f"Geri Bildirim Yanıtı ({status_label})"
            if next_note:
                body = f"{feedback.subject}: {next_note[:220]}"
            else:
                body = (
                    f"'{feedback.subject}' başlıklı bildiriminizin durumu "
                    f"'{status_label}' olarak güncellendi."
                )
            Notification.objects.create(
                recipient=feedback.author,
                institution=feedback.institution,
                title=title,
                message=body,
                link="/dashboard",
            )
            send_web_push_to_users(
                [feedback.author_id],
                title=title,
                body=body,
                url="/dashboard",
            )

    def perform_destroy(self, instance):
        if (
            is_system_admin(self.request.user)
            or instance.author_id == self.request.user.pk
        ):
            instance.delete()
            return
        raise PermissionDenied("Bu geri bildirimi silme yetkiniz yok.")
