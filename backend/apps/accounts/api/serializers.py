from rest_framework import serializers
from django.contrib.auth.password_validation import validate_password
from django.db import transaction

from apps.accounts.formatting import (
    normalize_tr_title,
    normalize_tr_upper,
)
from apps.accounts.models import User
from apps.accounts.rbac import (
    APPLICATION_ROLES,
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
            "title",
            "phone",
            "mobile_phone",
            "extension_number",
            "groups",
            "role",
        )

    def get_role(self, user):
        return get_application_role(user)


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
            "role",
            "role_assignment",
            "groups",
            "is_active",
            "password",
        )

    def get_role(self, user):
        return get_application_role(user)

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
        password = validated_data.pop("password")
        role = validated_data.pop("role_assignment")
        user = User(**validated_data)
        user.set_password(password)
        user.save()
        assign_application_role(user, role)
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
