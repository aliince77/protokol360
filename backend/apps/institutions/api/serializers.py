import io
import logging
import os
import secrets
import time
from PIL import Image, ImageOps
from django.conf import settings
from django.core.exceptions import ValidationError as DjangoValidationError
from django.core.files.base import ContentFile
from django.core.mail import send_mail
from django.core.validators import URLValidator
from django.db import transaction
from datetime import timedelta
from django.utils import timezone
from rest_framework import serializers

logger = logging.getLogger(__name__)

from apps.accounts.emails import PUBLIC_SITE_URL, send_protokol360_email
from apps.accounts.formatting import (
    format_tr_phone,
    normalize_tr_title,
    normalize_tr_upper,
)
from apps.accounts.models import User
from apps.accounts.rbac import (
    INSTITUTION_ADMIN,
    INSTITUTION_SYSTEM_ADMIN,
    assign_application_role,
    get_application_role,
    is_system_admin,
)
from apps.institutions.models import (
    Institution,
    InstitutionRequest,
    PlatformReview,
    SupportFeedback,
)


def resize_institution_logo(uploaded_file, max_size: tuple[int, int] = (256, 256)) -> ContentFile:
    """Proportionally resize and optimize an uploaded institution logo as PNG."""
    image = Image.open(uploaded_file)
    image = ImageOps.exif_transpose(image)
    if image.mode not in ("RGBA", "RGB"):
        image = image.convert("RGBA")
    image.thumbnail(max_size, Image.Resampling.LANCZOS)

    buffer = io.BytesIO()
    image.save(buffer, format="PNG", optimize=True)
    stem = os.path.splitext(getattr(uploaded_file, "name", "logo") or "logo")[0]
    return ContentFile(buffer.getvalue(), name=f"{stem}.png")


class InstitutionSerializer(serializers.ModelSerializer):
    institution_type_label = serializers.CharField(
        source="get_institution_type_display", read_only=True
    )
    manager_first_name = serializers.CharField(
        write_only=True, required=False, allow_blank=True, max_length=150
    )
    manager_last_name = serializers.CharField(
        write_only=True, required=False, allow_blank=True, max_length=150
    )
    manager_title = serializers.CharField(
        write_only=True, required=False, allow_blank=True, max_length=150
    )
    manager_phone = serializers.CharField(
        write_only=True, required=False, allow_blank=True, max_length=20
    )
    manager_email = serializers.EmailField(
        write_only=True, required=False, allow_blank=True
    )
    manager_password = serializers.CharField(
        write_only=True, required=False, allow_blank=True
    )
    sysadmin_first_name = serializers.CharField(
        write_only=True, required=False, allow_blank=True, max_length=150
    )
    sysadmin_last_name = serializers.CharField(
        write_only=True, required=False, allow_blank=True, max_length=150
    )
    sysadmin_title = serializers.CharField(
        write_only=True, required=False, allow_blank=True, max_length=150
    )
    sysadmin_phone = serializers.CharField(
        write_only=True, required=False, allow_blank=True, max_length=20
    )
    sysadmin_email = serializers.EmailField(
        write_only=True, required=False, allow_blank=True
    )
    sysadmin_password = serializers.CharField(
        write_only=True, required=False, allow_blank=True
    )

    class Meta:
        model = Institution
        fields = (
            "id",
            "name",
            "short_name",
            "institution_type",
            "institution_type_label",
            "phone",
            "landline_1",
            "landline_2",
            "email",
            "website",
            "address",
            "logo",
            "allow_public_reference",
            "last_outreach_at",
            "manager_first_name",
            "manager_last_name",
            "manager_title",
            "manager_phone",
            "manager_email",
            "manager_password",
            "sysadmin_first_name",
            "sysadmin_last_name",
            "sysadmin_title",
            "sysadmin_phone",
            "sysadmin_email",
            "sysadmin_password",
            "is_active",
            "created_at",
            "updated_at",
        )
        read_only_fields = ("created_at", "updated_at", "last_outreach_at")

    def validate_logo(self, value):
        if value:
            return resize_institution_logo(value)
        return value

    def _find_institution_role_user(self, institution: Institution, role: str):
        prefetched = getattr(institution, "prefetched_role_users", None)
        if prefetched is not None:
            for candidate in prefetched:
                if any(group.name == role for group in candidate.groups.all()):
                    return candidate
            return None
        return (
            User.objects.filter(institution=institution, groups__name=role)
            .order_by("-is_active", "id")
            .first()
        )

    def to_representation(self, instance):
        data = super().to_representation(instance)
        for prefix, role in (
            ("manager", INSTITUTION_ADMIN),
            ("sysadmin", INSTITUTION_SYSTEM_ADMIN),
        ):
            role_user = self._find_institution_role_user(instance, role)
            data[f"{prefix}_first_name"] = role_user.first_name if role_user else ""
            data[f"{prefix}_last_name"] = role_user.last_name if role_user else ""
            data[f"{prefix}_title"] = role_user.title if role_user else ""
            data[f"{prefix}_phone"] = role_user.mobile_phone if role_user else ""
            data[f"{prefix}_email"] = (
                (role_user.email or role_user.username) if role_user else ""
            )
        email_warnings = getattr(self, "_email_warnings", None)
        if email_warnings:
            data["email_warnings"] = list(email_warnings)

        request = self.context.get("request")
        if (
            request is not None
            and is_system_admin(request.user)
            and hasattr(instance, "active_users_count")
        ):
            last_activity = getattr(instance, "effective_last_activity", None)
            records_count = int(getattr(instance, "records_count", 0) or 0)
            now = timezone.now()
            seven_days_ago = now - timedelta(days=7)
            thirty_days_ago = now - timedelta(days=30)
            if last_activity and last_activity >= seven_days_ago and records_count > 0:
                usage_status = "active"
            elif last_activity and last_activity >= thirty_days_ago:
                usage_status = "low"
            else:
                usage_status = "inactive"
            data["usage_summary"] = {
                "active_users": int(getattr(instance, "active_users_count", 0) or 0),
                "records_count": records_count,
                "last_activity_at": last_activity.isoformat() if last_activity else None,
                "status": usage_status,
            }
        else:
            data["usage_summary"] = None

        return data

    def validate(self, attrs):
        if "name" in attrs and attrs["name"]:
            attrs["name"] = normalize_tr_upper(attrs["name"])

        for phone_field in (
            "phone",
            "landline_1",
            "landline_2",
            "manager_phone",
            "sysadmin_phone",
        ):
            if phone_field in attrs and attrs[phone_field]:
                attrs[phone_field] = format_tr_phone(attrs[phone_field])

        for title_field in (
            "manager_first_name",
            "manager_title",
            "sysadmin_first_name",
            "sysadmin_title",
        ):
            if title_field in attrs and attrs[title_field]:
                attrs[title_field] = normalize_tr_title(attrs[title_field])

        for upper_field in ("manager_last_name", "sysadmin_last_name"):
            if upper_field in attrs and attrs[upper_field]:
                attrs[upper_field] = normalize_tr_upper(attrs[upper_field])

        for email_field in ("email", "manager_email", "sysadmin_email"):
            if email_field in attrs and attrs[email_field]:
                attrs[email_field] = attrs[email_field].strip().lower()

        for req_field, req_label in (
            ("manager_first_name", "Kurum Yöneticisi adı"),
            ("manager_last_name", "Kurum Yöneticisi soyadı"),
            ("manager_phone", "Kurum Yöneticisi GSM"),
            ("manager_email", "Kurum Yöneticisi e-posta (kullanıcı adı)"),
        ):
            if req_field in attrs and not (attrs[req_field] or "").strip():
                raise serializers.ValidationError(
                    {req_field: f"{req_label} alanı zorunludur."}
                )

        existing_manager = (
            self._find_institution_role_user(self.instance, INSTITUTION_ADMIN)
            if self.instance is not None
            else None
        )
        existing_sysadmin = (
            self._find_institution_role_user(self.instance, INSTITUTION_SYSTEM_ADMIN)
            if self.instance is not None
            else None
        )
        effective_manager_email = attrs.get(
            "manager_email",
            (existing_manager.email or existing_manager.username)
            if existing_manager is not None
            else "",
        )
        effective_sysadmin_email = attrs.get(
            "sysadmin_email",
            (existing_sysadmin.email or existing_sysadmin.username)
            if existing_sysadmin is not None
            else "",
        )
        if (
            effective_manager_email
            and effective_sysadmin_email
            and effective_manager_email == effective_sysadmin_email
        ):
            raise serializers.ValidationError(
                {
                    "sysadmin_email": (
                        "Kurum Sistem Admini e-postası Kurum Yöneticisi e-postası ile aynı olamaz."
                    )
                }
            )

        for field_name, role, label in (
            ("manager_email", INSTITUTION_ADMIN, "kurum yöneticisi"),
            ("sysadmin_email", INSTITUTION_SYSTEM_ADMIN, "kurum sistem admini"),
        ):
            email_val = attrs.get(field_name)
            if not email_val:
                continue
            existing_user = (
                self._find_institution_role_user(self.instance, role)
                if self.instance is not None
                else None
            )
            conflict_qs = User.objects.filter(username=email_val)
            if existing_user is not None:
                existing_email = (
                    existing_user.email or existing_user.username
                ).strip().lower()
                if existing_email == email_val:
                    conflict_qs = conflict_qs.exclude(pk=existing_user.pk)
            if conflict_qs.exists():
                raise serializers.ValidationError(
                    {field_name: f"Bu {label} e-postası zaten sistemde kayıtlı."}
                )
        return attrs

    def _create_institution_user(
        self,
        *,
        institution: Institution,
        email: str,
        first_name: str,
        last_name: str,
        title: str,
        phone: str,
        raw_password: str,
        role: str,
    ) -> None:
        temp_password = raw_password or f"P360!{secrets.token_urlsafe(8)}"
        account = User(
            username=email,
            email=email,
            first_name=first_name,
            last_name=last_name,
            title=title,
            mobile_phone=phone,
            institution=institution,
            must_change_password=True,
        )
        account.set_password(temp_password)
        account.save()
        assign_application_role(account, role)

        try:
            send_protokol360_email(
                subject=f"Protokol360 {role} Hesap Bilgileriniz",
                recipient_list=[email],
                plain_text=(
                    f"Merhaba {account.get_full_name() or email},\n\n"
                    f"{institution.name} için {role} hesabınız oluşturuldu.\n"
                    f"Kullanıcı adı (E-posta): {account.username}\n"
                    f"Geçici şifre: {temp_password}\n\n"
                    "Güvenliğiniz için ilk girişte şifrenizi değiştirmeniz istenecektir."
                ),
                badge="Hesabınız Hazır",
                title=f"{institution.name} — {role} Hesap Bilgileriniz",
                greeting=f"Merhaba {account.get_full_name() or email},",
                paragraphs=[
                    f"{institution.name} için Protokol360 {role} hesabınız oluşturulmuş ve kullanıma açılmıştır.",
                    "Aşağıdaki geçici giriş bilgilerini kullanarak sisteme giriş yapabilirsiniz.",
                ],
                details=[
                    ("Kurum / Kuruluş", institution.name),
                    ("Yetki Rolü", role),
                    ("Kullanıcı Adı (E-posta)", account.username),
                    ("Geçici Şifre", temp_password),
                ],
                highlight_labels={"Geçici Şifre"},
                notice="Güvenliğiniz için ilk girişinizde kendi şifrenizi belirlemeniz istenecektir.",
                cta_label="Sisteme Giriş Yap →",
                cta_url=f"{PUBLIC_SITE_URL}/auth/login",
                mail_sender=send_mail,
            )
        except Exception as exc:
            logger.warning("Failed to send onboarding email to %s: %s", email, exc)
            warnings = getattr(self, "_email_warnings", None)
            if warnings is None:
                warnings = []
                self._email_warnings = warnings
            warnings.append(
                f"{email} adresine bilgilendirme e-postası gönderilemedi; Kullanıcılar ekranından daveti yeniden gönderebilirsiniz."
            )

    def _extract_role_payload(self, validated_data: dict) -> dict[str, str]:
        fields = (
            "manager_first_name",
            "manager_last_name",
            "manager_title",
            "manager_phone",
            "manager_email",
            "manager_password",
            "sysadmin_first_name",
            "sysadmin_last_name",
            "sysadmin_title",
            "sysadmin_phone",
            "sysadmin_email",
            "sysadmin_password",
        )
        return {
            field: (validated_data.pop(field, "") or "").strip()
            for field in fields
        }

    @transaction.atomic
    def create(self, validated_data):
        self._email_warnings = []
        role_data = self._extract_role_payload(validated_data)
        institution = super().create(validated_data)

        if role_data["manager_email"]:
            self._create_institution_user(
                institution=institution,
                email=role_data["manager_email"],
                first_name=role_data["manager_first_name"],
                last_name=role_data["manager_last_name"],
                title=role_data["manager_title"],
                phone=role_data["manager_phone"],
                raw_password=role_data["manager_password"],
                role=INSTITUTION_ADMIN,
            )

        if role_data["sysadmin_email"]:
            self._create_institution_user(
                institution=institution,
                email=role_data["sysadmin_email"],
                first_name=role_data["sysadmin_first_name"],
                last_name=role_data["sysadmin_last_name"],
                title=role_data["sysadmin_title"],
                phone=role_data["sysadmin_phone"],
                raw_password=role_data["sysadmin_password"],
                role=INSTITUTION_SYSTEM_ADMIN,
            )

        return institution

    def _sync_institution_user(
        self,
        *,
        institution: Institution,
        email: str,
        first_name: str,
        last_name: str,
        title: str,
        phone: str,
        raw_password: str,
        role: str,
    ) -> None:
        if not email:
            return
        existing_user = self._find_institution_role_user(institution, role)
        if existing_user is None:
            self._create_institution_user(
                institution=institution,
                email=email,
                first_name=first_name,
                last_name=last_name,
                title=title,
                phone=phone,
                raw_password=raw_password,
                role=role,
            )
            return

        existing_email = (
            existing_user.email or existing_user.username
        ).strip().lower()
        if existing_email != email.strip().lower():
            existing_user.is_active = False
            existing_user.save(update_fields=["is_active"])
            self._create_institution_user(
                institution=institution,
                email=email,
                first_name=first_name,
                last_name=last_name,
                title=title,
                phone=phone,
                raw_password=raw_password,
                role=role,
            )
            return

        existing_user.first_name = first_name
        existing_user.last_name = last_name
        existing_user.title = title
        existing_user.mobile_phone = phone
        existing_user.save(
            update_fields=[
                "first_name",
                "last_name",
                "title",
                "mobile_phone",
            ]
        )

    @transaction.atomic
    def update(self, instance, validated_data):
        self._email_warnings = []
        role_data = self._extract_role_payload(validated_data)
        institution = super().update(instance, validated_data)

        self._sync_institution_user(
            institution=institution,
            email=role_data["manager_email"],
            first_name=role_data["manager_first_name"],
            last_name=role_data["manager_last_name"],
            title=role_data["manager_title"],
            phone=role_data["manager_phone"],
            raw_password=role_data["manager_password"],
            role=INSTITUTION_ADMIN,
        )
        self._sync_institution_user(
            institution=institution,
            email=role_data["sysadmin_email"],
            first_name=role_data["sysadmin_first_name"],
            last_name=role_data["sysadmin_last_name"],
            title=role_data["sysadmin_title"],
            phone=role_data["sysadmin_phone"],
            raw_password=role_data["sysadmin_password"],
            role=INSTITUTION_SYSTEM_ADMIN,
        )
        if hasattr(institution, "prefetched_role_users"):
            delattr(institution, "prefetched_role_users")
        return institution


def provision_institution_user(
    *,
    institution: Institution,
    email: str,
    first_name: str,
    last_name: str,
    title: str,
    phone: str,
    raw_password: str,
    role: str,
) -> list[str]:
    """Create an institution user, assign role, and send onboarding email."""
    temp_password = raw_password or f"P360!{secrets.token_urlsafe(8)}"
    account = User(
        username=email,
        email=email,
        first_name=first_name,
        last_name=last_name,
        title=title,
        mobile_phone=phone,
        institution=institution,
        must_change_password=True,
    )
    account.set_password(temp_password)
    account.save()
    assign_application_role(account, role)

    warnings: list[str] = []
    is_individual = institution.institution_type == "individual"
    full_name = account.get_full_name() or email
    try:
        send_protokol360_email(
            subject=(
                "Protokol360 Bireysel Hesap Bilgileriniz"
                if is_individual
                else f"Protokol360 {role} Hesap Bilgileriniz"
            ),
            recipient_list=[email],
            plain_text=(
                (
                    f"Merhaba {full_name},\n\n"
                    "Protokol360 bireysel kullanım başvurunuz onaylanarak hesabınız oluşturuldu.\n"
                    f"Kullanıcı adı (E-posta): {account.username}\n"
                    f"Geçici şifre: {temp_password}\n\n"
                    "Güvenliğiniz için ilk girişte şifrenizi değiştirmeniz istenecektir."
                )
                if is_individual
                else (
                    f"Merhaba {full_name},\n\n"
                    f"{institution.name} için {role} hesabınız oluşturuldu.\n"
                    f"Kullanıcı adı (E-posta): {account.username}\n"
                    f"Geçici şifre: {temp_password}\n\n"
                    "Güvenliğiniz için ilk girişte şifrenizi değiştirmeniz istenecektir."
                )
            ),
            badge="Hesabınız Onaylandı",
            title=(
                "Protokol360 — Bireysel Hesap Bilgileriniz"
                if is_individual
                else f"{institution.name} — {role} Hesap Bilgileriniz"
            ),
            greeting=f"Merhaba {full_name},",
            paragraphs=(
                [
                    "Protokol360 bireysel kullanım başvurunuz onaylanarak hesabınız kullanıma açılmıştır.",
                    "Aşağıdaki geçici giriş bilgilerini kullanarak sisteme giriş yapabilirsiniz.",
                ]
                if is_individual
                else [
                    f"{institution.name} için Protokol360 {role} hesabınız onaylanarak kullanıma açılmıştır.",
                    "Aşağıdaki geçici giriş bilgilerini kullanarak sisteme giriş yapabilirsiniz.",
                ]
            ),
            details=(
                [
                    ("Hesap Sahibi", full_name),
                    ("Üyelik Türü", "Şahıs / Bireysel"),
                    ("Kullanıcı Adı (E-posta)", account.username),
                    ("Geçici Şifre", temp_password),
                ]
                if is_individual
                else [
                    ("Kurum / Kuruluş", institution.name),
                    ("Yetki Rolü", role),
                    ("Kullanıcı Adı (E-posta)", account.username),
                    ("Geçici Şifre", temp_password),
                ]
            ),
            highlight_labels={"Geçici Şifre"},
            notice="Güvenliğiniz için ilk girişinizde kendi şifrenizi belirlemeniz istenecektir.",
            cta_label="Sisteme Giriş Yap →",
            cta_url=f"{PUBLIC_SITE_URL}/auth/login",
            mail_sender=send_mail,
        )
    except Exception as exc:
        logger.warning("Failed to send onboarding email to %s: %s", email, exc)
        warnings.append(
            f"{email} adresine bilgilendirme e-postası gönderilemedi; Kullanıcılar ekranından daveti yeniden gönderebilirsiniz."
        )
    return warnings


class PublicInstitutionRequestSerializer(serializers.ModelSerializer):
    hp_check = serializers.CharField(
        required=False, allow_blank=True, write_only=True
    )
    form_started_at = serializers.IntegerField(
        required=False, write_only=True
    )

    class Meta:
        model = InstitutionRequest
        fields = (
            "id",
            "applicant_type",
            "organization_name",
            "short_name",
            "phone",
            "landline",
            "organization_email",
            "website",
            "address",
            "contact_first_name",
            "contact_last_name",
            "contact_title",
            "contact_phone",
            "contact_email",
            "notes",
            "status",
            "created_at",
            "hp_check",
            "form_started_at",
        )
        read_only_fields = ("id", "status", "created_at")
        extra_kwargs = {
            "organization_name": {"required": False, "allow_blank": True},
        }

    def validate(self, attrs):
        hp_check = (attrs.pop("hp_check", "") or "").strip()
        if hp_check:
            raise serializers.ValidationError(
                {"detail": "Geçersiz form gönderimi."}
            )
        form_started_at = attrs.pop("form_started_at", None)
        if form_started_at is not None:
            elapsed_ms = int(time.time() * 1000) - int(form_started_at)
            if elapsed_ms < 1500:
                raise serializers.ValidationError(
                    {
                        "detail": (
                            "Form çok hızlı gönderildi. Lütfen birkaç saniye bekleyip tekrar deneyin."
                        )
                    }
                )

        raw_org_name = (attrs.get("organization_name") or "").strip()
        if not raw_org_name:
            if attrs.get("applicant_type") == "individual":
                raw_org_name = (
                    f"{attrs.get('contact_first_name', '')} "
                    f"{attrs.get('contact_last_name', '')}"
                ).strip()
            else:
                raise serializers.ValidationError(
                    {"organization_name": "Kurum / kuruluş adı zorunludur."}
                )
        attrs["organization_name"] = normalize_tr_upper(raw_org_name)
        if attrs.get("short_name"):
            attrs["short_name"] = attrs["short_name"].strip()
        for phone_field in ("phone", "landline", "contact_phone"):
            if attrs.get(phone_field):
                attrs[phone_field] = format_tr_phone(attrs[phone_field])
        attrs["contact_first_name"] = normalize_tr_title(attrs["contact_first_name"])
        attrs["contact_last_name"] = normalize_tr_upper(attrs["contact_last_name"])
        if attrs.get("contact_title"):
            attrs["contact_title"] = normalize_tr_title(attrs["contact_title"])
        if attrs.get("organization_email"):
            attrs["organization_email"] = attrs["organization_email"].strip().lower()
        if attrs.get("website"):
            raw_web = attrs["website"].strip()
            if raw_web and not raw_web.startswith(("http://", "https://")):
                raw_web = f"https://{raw_web}"
            if raw_web:
                url_validator = URLValidator(schemes=["http", "https"])
                try:
                    url_validator(raw_web)
                except DjangoValidationError as exc:
                    raise serializers.ValidationError(
                        {"website": "Lütfen geçerli bir web adresi girin."}
                    ) from exc
            attrs["website"] = raw_web
        attrs["contact_email"] = attrs["contact_email"].strip().lower()

        if Institution.objects.filter(name=attrs["organization_name"]).exists():
            raise serializers.ValidationError(
                {
                    "organization_name": (
                        "Bu kurum veya kuruluş adı sistemde zaten kayıtlı."
                    )
                }
            )
        if User.objects.filter(username=attrs["contact_email"]).exists():
            raise serializers.ValidationError(
                {
                    "contact_email": (
                        "Bu e-posta adresi ile sistemde zaten bir kullanıcı hesabı bulunuyor."
                    )
                }
            )
        if InstitutionRequest.objects.filter(
            contact_email=attrs["contact_email"], status="pending"
        ).exists():
            raise serializers.ValidationError(
                {
                    "contact_email": (
                        "Bu e-posta adresi için incelenmekte olan bir başvurunuz zaten var."
                    )
                }
            )
        return attrs


class InstitutionRequestSerializer(serializers.ModelSerializer):
    applicant_type_label = serializers.CharField(
        source="get_applicant_type_display", read_only=True
    )
    status_label = serializers.CharField(source="get_status_display", read_only=True)
    reviewed_by_name = serializers.SerializerMethodField()

    class Meta:
        model = InstitutionRequest
        fields = (
            "id",
            "applicant_type",
            "applicant_type_label",
            "organization_name",
            "short_name",
            "phone",
            "landline",
            "organization_email",
            "website",
            "address",
            "contact_first_name",
            "contact_last_name",
            "contact_title",
            "contact_phone",
            "contact_email",
            "notes",
            "status",
            "status_label",
            "rejection_reason",
            "created_institution",
            "reviewed_by",
            "reviewed_by_name",
            "reviewed_at",
            "created_at",
            "updated_at",
        )

    def get_reviewed_by_name(self, obj):
        if obj.reviewed_by is None:
            return None
        full = f"{obj.reviewed_by.first_name} {obj.reviewed_by.last_name}".strip()
        return full or obj.reviewed_by.username


class PlatformReviewSerializer(serializers.ModelSerializer):
    author_name = serializers.SerializerMethodField()
    author_role = serializers.SerializerMethodField()
    author_title = serializers.CharField(source="author.title", read_only=True)
    institution_name = serializers.CharField(
        source="institution.name", read_only=True, allow_null=True
    )

    class Meta:
        model = PlatformReview
        fields = (
            "id",
            "author",
            "author_name",
            "author_role",
            "author_title",
            "institution",
            "institution_name",
            "rating",
            "comment",
            "is_published",
            "created_at",
            "updated_at",
        )
        read_only_fields = (
            "id",
            "author",
            "institution",
            "created_at",
            "updated_at",
        )

    def get_author_name(self, obj):
        full = f"{obj.author.first_name} {obj.author.last_name}".strip()
        return full or obj.author.username

    def get_author_role(self, obj):
        return get_application_role(obj.author)

    def validate_rating(self, value):
        if value < 1 or value > 5:
            raise serializers.ValidationError("Puan 1 ile 5 arasında olmalıdır.")
        return value

    def validate_comment(self, value):
        cleaned = " ".join((value or "").strip().split())
        if len(cleaned) < 10:
            raise serializers.ValidationError(
                "Değerlendirme yorumu en az 10 karakter olmalıdır."
            )
        return cleaned


class SupportFeedbackSerializer(serializers.ModelSerializer):
    author_name = serializers.SerializerMethodField()
    author_role = serializers.SerializerMethodField()
    institution_name = serializers.CharField(
        source="institution.name", read_only=True, allow_null=True
    )
    feedback_type_label = serializers.CharField(
        source="get_feedback_type_display", read_only=True
    )
    status_label = serializers.CharField(
        source="get_status_display", read_only=True
    )

    class Meta:
        model = SupportFeedback
        fields = (
            "id",
            "author",
            "author_name",
            "author_role",
            "institution",
            "institution_name",
            "feedback_type",
            "feedback_type_label",
            "subject",
            "description",
            "screenshot",
            "status",
            "status_label",
            "admin_note",
            "created_at",
            "updated_at",
        )
        read_only_fields = (
            "id",
            "author",
            "institution",
            "created_at",
            "updated_at",
        )

    def get_author_name(self, obj):
        full = f"{obj.author.first_name} {obj.author.last_name}".strip()
        return full or obj.author.username

    def get_author_role(self, obj):
        return get_application_role(obj.author)

    def validate_subject(self, value):
        cleaned = " ".join((value or "").strip().split())
        if len(cleaned) < 3:
            raise serializers.ValidationError(
                "Konu başlığı en az 3 karakter olmalıdır."
            )
        return cleaned

    def validate_description(self, value):
        cleaned = (value or "").strip()
        if len(cleaned) < 10:
            raise serializers.ValidationError(
                "Açıklama en az 10 karakter olmalıdır."
            )
        return cleaned

    def validate_screenshot(self, value):
        if not value:
            return value
        max_bytes = 5 * 1024 * 1024
        if value.size > max_bytes:
            raise serializers.ValidationError(
                "Ekran görüntüsü en fazla 5 MB olabilir."
            )
        allowed_exts = (".png", ".jpg", ".jpeg", ".webp")
        name_lower = (value.name or "").lower()
        if not name_lower.endswith(allowed_exts):
            raise serializers.ValidationError(
                "Yalnızca PNG, JPG veya WEBP görselleri yüklenebilir."
            )
        return value
