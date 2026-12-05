from rest_framework import serializers

from apps.accounts.rbac import is_system_admin
from apps.calls.models import CallLog
from apps.contacts.models import Contact


def _format_user_name(user):
    if user is None:
        return None
    full_name = f"{user.first_name} {user.last_name}".strip()
    return full_name or user.username


class CallLogSerializer(serializers.ModelSerializer):
    contact_name = serializers.SerializerMethodField()
    contact_phone = serializers.SerializerMethodField()
    created_by_name = serializers.SerializerMethodField()
    owner_institution = serializers.IntegerField(
        source="contact.owner_institution_id",
        read_only=True,
        allow_null=True,
    )

    class Meta:
        model = CallLog
        fields = (
            "id",
            "contact",
            "contact_name",
            "contact_phone",
            "created_by",
            "created_by_name",
            "owner_institution",
            "call_type",
            "status",
            "subject",
            "note",
            "callback_at",
            "created_at",
        )
        read_only_fields = (
            "created_by",
            "created_by_name",
            "owner_institution",
            "created_at",
        )

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        request = self.context.get("request")
        if request is not None and not is_system_admin(request.user):
            self.fields["contact"].queryset = Contact.objects.filter(
                owner_institution_id=request.user.institution_id
            )

    def get_contact_name(self, obj):
        if obj.contact is None:
            return None
        return f"{obj.contact.first_name} {obj.contact.last_name or ''}".strip()

    def get_contact_phone(self, obj):
        if obj.contact is None:
            return None
        return obj.contact.mobile_phone or obj.contact.phone

    def get_created_by_name(self, obj):
        return _format_user_name(obj.created_by)

    def validate(self, attrs):
        request = self.context["request"]
        user = request.user
        contact = attrs.get(
            "contact",
            self.instance.contact if self.instance is not None else None,
        )
        if (
            not is_system_admin(user)
            and contact is not None
            and contact.owner_institution_id != user.institution_id
        ):
            raise serializers.ValidationError(
                {"contact": "Arama kaydı yalnızca kendi kurumunuzdaki kişilere eklenebilir."}
            )
        return attrs
