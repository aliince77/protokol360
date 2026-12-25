import logging

from rest_framework import serializers
from django.conf import settings
from django.contrib.auth.password_validation import validate_password
from django.core.mail import send_mail
from django.db import transaction

logger = logging.getLogger(__name__)

from apps.accounts.formatting import (
    normalize_tr_title,
    normalize_tr_upper,
)
from apps.accounts.emails import PUBLIC_SITE_URL, send_protokol360_email
from apps.accounts.models import User
from apps.accounts.rbac import (
    APPLICATION_ROLES,
    INSTITUTION_ADMIN,
    INSTITUTION_SYSTEM_ADMIN,
    SYSTEM_ADMIN,
    assign_application_role,
    get_application_role,
    is_system_admin,
)
from apps.institutions.models import Institution


class UserSerializer(serializers.ModelSerializer):
    institution = serializers.CharField(
        source="institution.name",
        read_only=True,
        allow_null=True,
    )
    institution_id = serializers.IntegerField(
        read_only=True,
        allow_null=True,
    )
    groups = serializers.SlugRelatedField(
        many=True,
        read_only=True,
        slug_field="name",
    )
    role = serializers.SerializerMethodField()
    institution_name = serializers.CharField(
        source="institution.name",
        read_only=True,
        allow_null=True,
    )
    institution_logo = serializers.SerializerMethodField()
    institution_allow_public_reference = serializers.SerializerMethodField()

    class Meta:
        model = User
        fields = (
            "id",
            "username",
            "first_name",
            "last_name",
            "email",
            "institution",
            "institution_id",
            "institution_name",
            "institution_logo",
            "institution_allow_public_reference",
            "title",
            "department",
            "office_location",
            "phone",
            "mobile_phone",
            "extension_number",
            "address",
            "bio",
            "emergency_contact_name",
            "emergency_contact_phone",
            "photo",
            "groups",
            "role",
            "must_change_password",
            "email_otp_enabled",
            "totp_enabled",
            "dashboard_preferences",
            "last_seen_at",
        )

    def get_role(self, user):
        return get_application_role(user)

    def get_can_permanently_delete(self, user):
        request = self.context.get("request")
        actor = request.user if request is not None else None
        eligible, _ = check_user_permanent_delete_eligibility(actor, user)
        return eligible

    def get_permanent_delete_reason(self, user):
        request = self.context.get("request")
        actor = request.user if request is not None else None
        _, reason = check_user_permanent_delete_eligibility(actor, user)
        return reason

    def get_institution_logo(self, user):
        if not user.institution or not user.institution.logo:
            return None
        request = self.context.get("request")
        url = user.institution.logo.url
        return request.build_absolute_uri(url) if request is not None else url

    def get_institution_allow_public_reference(self, user):
        if not user.institution:
            return False
        return bool(user.institution.allow_public_reference)


class ProfileUpdateSerializer(serializers.ModelSerializer):
    remove_photo = serializers.BooleanField(
        write_only=True,
        required=False,
        default=False,
    )

    class Meta:
        model = User
        fields = (
            "first_name",
            "last_name",
            "title",
            "department",
            "office_location",
            "phone",
            "extension_number",
            "mobile_phone",
            "address",
            "bio",
            "emergency_contact_name",
            "emergency_contact_phone",
            "photo",
            "remove_photo",
            "dashboard_preferences",
        )

    def validate_dashboard_preferences(self, value):
        if not isinstance(value, dict):
            raise serializers.ValidationError("Geçersiz ana sayfa tercih formatı.")
        allowed_keys = {
            "show_countdown",
            "show_reminders",
            "show_meetings",
            "show_tasks",
            "show_notes_card",
            "show_visits",
            "show_pin_bar",
            "show_agenda",
        }
        cleaned = {}
        for key in allowed_keys:
            if key in value:
                cleaned[key] = bool(value[key])
        if "card_order" in value:
            raw_order = value.get("card_order")
            default_cards = ["meetings", "tasks", "notes", "visits"]
            if isinstance(raw_order, list):
                valid_order = []
                for item in raw_order:
                    if item in default_cards and item not in valid_order:
                        valid_order.append(item)
                for item in default_cards:
                    if item not in valid_order:
                        valid_order.append(item)
                cleaned["card_order"] = valid_order
        if "pinned_items" in value:
            raw_pins = value.get("pinned_items")
            allowed_kinds = {"custom", "meeting", "note", "task", "visit"}
            if isinstance(raw_pins, list):
                cleaned_pins = []
                for item in raw_pins[:30]:
                    if not isinstance(item, dict):
                        continue
                    title = str(item.get("title") or "").strip()[:160]
                    if not title:
                        continue
                    item_id = str(item.get("id") or "").strip()[:64]
                    if not item_id:
                        continue
                    kind = str(item.get("kind") or "custom").strip()
                    if kind not in allowed_kinds:
                        kind = "custom"
                    subtitle = str(item.get("subtitle") or "").strip()[:200]
                    link = str(item.get("link") or "").strip()[:120]
                    if link and not link.startswith("/"):
                        link = ""
                    source_id = item.get("source_id")
                    if not isinstance(source_id, int):
                        source_id = None
                    cleaned_pins.append(
                        {
                            "id": item_id,
                            "kind": kind,
                            "source_id": source_id,
                            "title": title,
                            "subtitle": subtitle,
                            "link": link,
                        }
                    )
                cleaned["pinned_items"] = cleaned_pins
        return cleaned

    def validate_first_name(self, value):
        return normalize_tr_title(value)

    def validate_last_name(self, value):
        return normalize_tr_upper(value)

    def validate_title(self, value):
        return normalize_tr_title(value)

    def validate_department(self, value):
        return normalize_tr_title(value)

    def validate_emergency_contact_name(self, value):
        return normalize_tr_title(value)

    def update(self, instance, validated_data):
        remove_photo = validated_data.pop("remove_photo", False)
        if remove_photo and "photo" not in validated_data:
            if instance.photo:
                instance.photo.delete(save=False)
            instance.photo = None
        return super().update(instance, validated_data)


def check_user_permanent_delete_eligibility(actor, target_user):
    """Allow permanent deletion for inactive users with no operational records.

    Institution admins can delete inactive users who never logged in and have
    no records. System admins can also delete inactive users who only logged in
    once (no operational records such as tasks, meetings, calls, notes, chat).
    """
    if actor is not None and target_user.pk == actor.pk:
        return False, "Kendi kullanıcı hesabınızı silemezsiniz."
    if target_user.is_superuser or is_system_admin(target_user):
        return False, "Sistem yöneticisi hesabı kalıcı olarak silinemez."
    if target_user.is_active:
        return False, "Yalnızca pasif durumdaki kullanıcılar kalıcı olarak silinebilir."

    actor_is_sysadmin = actor is not None and is_system_admin(actor)
    if not actor_is_sysadmin and (
        target_user.last_login is not None or target_user.last_seen_at is not None
    ):
        return (
            False,
            "Sisteme giriş yapmış kullanıcılar yalnızca Sistem Yöneticisi tarafından silinebilir.",
        )

    from django.apps import apps
    from django.db.models import Q

    checks = [
        ("calls", "CallLog", Q(created_by=target_user)),
        ("meetings", "Meeting", Q(created_by=target_user)),
        ("tasks", "Task", Q(created_by=target_user) | Q(assigned_to=target_user)),
        ("tasks", "TaskComment", Q(author=target_user)),
        ("official_notes", "OfficialNote", Q(created_by=target_user)),
        ("chat", "ChatMessage", Q(sender=target_user) | Q(recipient=target_user)),
        ("institutions", "InstitutionRequest", Q(reviewed_by=target_user)),
    ]
    if not actor_is_sysadmin:
        checks.insert(0, ("auditlogs", "AuditLog", Q(user=target_user)))

    for app_label, model_name, query in checks:
        model = apps.get_model(app_label, model_name)
        if model.objects.filter(query).exists():
            return (
                False,
                "Üzerinde görev, toplantı, çağrı, not veya mesaj kaydı bulunan kullanıcılar kalıcı olarak silinemez.",
            )

    return True, None


class UserManagementSerializer(serializers.ModelSerializer):
    institution = serializers.PrimaryKeyRelatedField(
        queryset=Institution.objects.all(),
        required=False,
        allow_null=True,
    )
    institution_name = serializers.CharField(
        source="institution.name",
        read_only=True,
        allow_null=True,
    )
    institution_logo = serializers.SerializerMethodField()
    institution_allow_public_reference = serializers.SerializerMethodField()
    groups = serializers.SlugRelatedField(
        many=True,
        read_only=True,
        slug_field="name",
    )
    role = serializers.SerializerMethodField()
    can_permanently_delete = serializers.SerializerMethodField()
    permanent_delete_reason = serializers.SerializerMethodField()
    role_assignment = serializers.ChoiceField(
        choices=[(role, role) for role in APPLICATION_ROLES],
        write_only=True,
        required=False,
    )
    password = serializers.CharField(
        write_only=True,
        required=True,
        validators=[validate_password],
    )

    class Meta:
        model = User
        fields = (
            "id",
            "username",
            "first_name",
            "last_name",
            "email",
            "institution",
            "institution_name",
            "institution_logo",
            "institution_allow_public_reference",
            "role",
            "role_assignment",
            "groups",
            "is_active",
            "must_change_password",
            "can_permanently_delete",
            "permanent_delete_reason",
            "password",
        )
        read_only_fields = ("must_change_password",)
        extra_kwargs = {
            "username": {"required": False},
        }

    def get_role(self, user):
        return get_application_role(user)

    def get_can_permanently_delete(self, user):
        request = self.context.get("request")
        actor = request.user if request is not None else None
        eligible, _ = check_user_permanent_delete_eligibility(actor, user)
        return eligible

    def get_permanent_delete_reason(self, user):
        request = self.context.get("request")
        actor = request.user if request is not None else None
        _, reason = check_user_permanent_delete_eligibility(actor, user)
        return reason

    def get_institution_logo(self, user):
        if not user.institution or not user.institution.logo:
            return None
        request = self.context.get("request")
        url = user.institution.logo.url
        return request.build_absolute_uri(url) if request is not None else url

    def get_institution_allow_public_reference(self, user):
        if not user.institution:
            return False
        return bool(user.institution.allow_public_reference)

    def to_representation(self, instance):
        data = super().to_representation(instance)
        email_warnings = getattr(self, "_email_warnings", None)
        if email_warnings:
            data["email_warnings"] = list(email_warnings)
        return data

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        if self.instance is not None:
            self.fields["password"].required = False

    def validate(self, attrs):
        request = self.context["request"]
        actor = request.user
        actor_is_system_admin = is_system_admin(actor)
        current_role = (
            get_application_role(self.instance) if self.instance is not None else None
        )
        requested_role = attrs.get("role_assignment", current_role)

        if requested_role is None:
            raise serializers.ValidationError(
                {"role_assignment": "Kullanıcıya bir uygulama rolü atanmalıdır."}
            )

        if self.instance is not None and self.instance.is_superuser:
            if requested_role != SYSTEM_ADMIN:
                raise serializers.ValidationError(
                    {"role_assignment": "Süper kullanıcı rolü değiştirilemez."}
                )

        if (
            self.instance is not None
            and self.instance.pk == actor.pk
            and attrs.get("is_active", self.instance.is_active) is False
        ):
            raise serializers.ValidationError(
                {"is_active": "Kendi hesabınızı devre dışı bırakamazsınız."}
            )

        if self.instance is not None:
            if self.instance.is_superuser or current_role == SYSTEM_ADMIN:
                if not actor_is_system_admin:
                    raise serializers.ValidationError(
                        {"detail": "Sistem yöneticisi hesabı değiştirilemez."}
                    )
            if self.instance.pk == actor.pk and requested_role != current_role:
                raise serializers.ValidationError(
                    {"role_assignment": "Kendi rolünüzü değiştiremezsiniz."}
                )

        if not actor_is_system_admin and requested_role == SYSTEM_ADMIN:
            raise serializers.ValidationError(
                {"role_assignment": "Sistem Yöneticisi rolü atanamaz."}
            )

        if (
            actor_is_system_admin
            and self.instance is None
            and requested_role not in {INSTITUTION_ADMIN, INSTITUTION_SYSTEM_ADMIN}
        ):
            raise serializers.ValidationError(
                {
                    "role_assignment": (
                        "Sistem yöneticisi yalnızca Kurum Yöneticisi veya Kurum Sistem Admini ekleyebilir."
                    )
                }
            )

        email = attrs.get("email")
        if email is not None:
            email = email.strip().lower()
            attrs["email"] = email

        if self.instance is None:
            effective_username = (attrs.get("username") or email or "").strip().lower()
            if not effective_username:
                raise serializers.ValidationError(
                    {"email": "E-posta (kullanıcı adı) alanı zorunludur."}
                )
            if User.objects.filter(username=effective_username).exists():
                raise serializers.ValidationError(
                    {"email": "Bu e-posta / kullanıcı adı zaten kayıtlı."}
                )
            attrs["username"] = effective_username
        elif email and "username" not in attrs and "@" in self.instance.username:
            attrs["username"] = email

        institution = attrs.get(
            "institution",
            self.instance.institution
            if self.instance is not None
            else actor.institution,
        )
        if not actor_is_system_admin:
            if institution is None or institution.pk != actor.institution_id:
                raise serializers.ValidationError(
                    {"institution": "Kullanıcı yalnızca kendi kurumunda yönetilebilir."}
                )
            attrs["institution"] = actor.institution
        elif requested_role != SYSTEM_ADMIN and institution is None:
            raise serializers.ValidationError(
                {"institution": "Bu rol için kurum seçilmelidir."}
            )

        if "first_name" in attrs:
            attrs["first_name"] = normalize_tr_title(attrs["first_name"])
        if "last_name" in attrs:
            attrs["last_name"] = normalize_tr_upper(attrs["last_name"])

        return attrs

    @transaction.atomic
    def create(self, validated_data):
        self._email_warnings = []
        password = validated_data.pop("password")
        role = validated_data.pop("role_assignment")
        user = User(**validated_data, must_change_password=True)
        user.set_password(password)
        user.save()
        assign_application_role(user, role)

        if user.email:
            institution_label = (
                user.institution.name if user.institution else "Protokol360"
            )
            try:
                send_protokol360_email(
                    subject="Protokol360 Hesap Bilgileriniz",
                    recipient_list=[user.email],
                    plain_text=(
                        f"Merhaba {user.get_full_name() or user.email},\n\n"
                        f"{institution_label} için {role} hesabınız oluşturuldu.\n"
                        f"Kullanıcı adı (E-posta): {user.username}\n"
                        f"Geçici şifre: {password}\n\n"
                        "Güvenliğiniz için ilk girişte şifrenizi değiştirmeniz istenecektir."
                    ),
                    badge="Hesap Daveti",
                    title="Protokol360 Hesabınız Oluşturuldu",
                    greeting=f"Merhaba {user.get_full_name() or user.email},",
                    paragraphs=[
                        f"{institution_label} için {role} hesabınız oluşturulmuştur.",
                    ],
                    details=[
                        ("Kurum / Kuruluş", institution_label),
                        ("Yetki Rolü", role),
                        ("Kullanıcı Adı (E-posta)", user.username),
                        ("Geçici Şifre", password),
                    ],
                    highlight_labels={"Geçici Şifre"},
                    notice="Güvenliğiniz için ilk girişinizde kendi şifrenizi belirlemeniz istenecektir.",
                    cta_label="Sisteme Giriş Yap →",
                    cta_url=f"{PUBLIC_SITE_URL}/auth/login",
                    mail_sender=send_mail,
                )
            except Exception as exc:
                logger.warning("Failed to send onboarding email to %s: %s", user.email, exc)
                self._email_warnings.append(
                    f"{user.email} adresine bilgilendirme e-postası gönderilemedi; listedeki zarf simgesiyle daveti yeniden gönderebilirsiniz."
                )
        return user

    @transaction.atomic
    def update(self, instance, validated_data):
        password = validated_data.pop("password", None)
        role = validated_data.pop("role_assignment", None)

        for field, value in validated_data.items():
            setattr(instance, field, value)
        if password:
            instance.set_password(password)
        instance.save()

        if role:
            assign_application_role(instance, role)
        return instance
