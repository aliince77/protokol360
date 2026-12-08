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
            "last_seen_at",
        )

    def get_role(self, user):
        return get_application_role(user)

    def get_institution_logo(self, user):
        if not user.institution or not user.institution.logo:
            return None
        request = self.context.get("request")
        url = user.institution.logo.url
        return request.build_absolute_uri(url) if request is not None else url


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
        )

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
    groups = serializers.SlugRelatedField(
        many=True,
        read_only=True,
        slug_field="name",
    )
    role = serializers.SerializerMethodField()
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
            "role",
            "role_assignment",
            "groups",
            "is_active",
            "must_change_password",
            "password",
        )
        read_only_fields = ("must_change_password",)
        extra_kwargs = {
            "username": {"required": False},
        }

    def get_role(self, user):
        return get_application_role(user)

    def get_institution_logo(self, user):
        if not user.institution or not user.institution.logo:
            return None
        request = self.context.get("request")
        url = user.institution.logo.url
        return request.build_absolute_uri(url) if request is not None else url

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

    def _sync_user_to_institution(self, user: User, role: str | None) -> None:
        if not user.institution_id or not user.is_active:
            return
        if role == INSTITUTION_ADMIN:
            prefix = "manager"
        elif role == INSTITUTION_SYSTEM_ADMIN:
            prefix = "sysadmin"
        else:
            return
        institution = user.institution
        setattr(institution, f"{prefix}_first_name", user.first_name)
        setattr(institution, f"{prefix}_last_name", user.last_name)
        setattr(institution, f"{prefix}_title", user.title)
        setattr(institution, f"{prefix}_phone", user.mobile_phone)
        setattr(institution, f"{prefix}_email", user.email or user.username)
        institution.save(
            update_fields=[
                f"{prefix}_first_name",
                f"{prefix}_last_name",
                f"{prefix}_title",
                f"{prefix}_phone",
                f"{prefix}_email",
                "updated_at",
            ]
        )

    @transaction.atomic
    def create(self, validated_data):
        self._email_warnings = []
        password = validated_data.pop("password")
        role = validated_data.pop("role_assignment")
        user = User(**validated_data, must_change_password=True)
        user.set_password(password)
        user.save()
        assign_application_role(user, role)
        self._sync_user_to_institution(user, role)

        if user.email:
            institution_label = (
                user.institution.name if user.institution else "Protokol360"
            )
            try:
                send_mail(
                    subject="Protokol360 Hesap Bilgileriniz",
                    message=(
                        f"Merhaba {user.get_full_name() or user.email},\n\n"
                        f"{institution_label} için {role} hesabınız oluşturuldu.\n"
                        f"Kullanıcı adı (E-posta): {user.username}\n"
                        f"Geçici şifre: {password}\n\n"
                        "Güvenliğiniz için ilk girişte şifrenizi değiştirmeniz istenecektir."
                    ),
                    from_email=getattr(
                        settings, "DEFAULT_FROM_EMAIL", "noreply@protokol360.local"
                    ),
                    recipient_list=[user.email],
                    fail_silently=False,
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
        effective_role = role or get_application_role(instance)
        self._sync_user_to_institution(instance, effective_role)
        return instance
