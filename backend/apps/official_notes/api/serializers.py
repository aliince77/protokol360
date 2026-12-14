from rest_framework import serializers

from apps.accounts.rbac import is_system_admin
from apps.contacts.models import Contact
from apps.institutions.models import Institution
from apps.meetings.models import Meeting
from apps.official_notes.models import OfficialNote


def _format_user_name(user):
    if user is None:
        return None
    full_name = f"{user.first_name} {user.last_name}".strip()
    return full_name or user.username


class OfficialNoteSerializer(serializers.ModelSerializer):
    institution_name = serializers.CharField(
        source="institution.name",
        read_only=True,
        allow_null=True,
    )
    created_by_name = serializers.SerializerMethodField()
    related_contact_name = serializers.SerializerMethodField()
    related_meeting_title = serializers.CharField(
        source="related_meeting.title",
        read_only=True,
        allow_null=True,
    )

    class Meta:
        model = OfficialNote
        fields = (
            "id",
            "title",
            "content",
            "institution",
            "institution_name",
            "created_by",
            "created_by_name",
            "related_contact",
            "related_contact_name",
            "related_meeting",
            "related_meeting_title",
            "priority",
            "is_pinned",
            "is_resolved",
            "resolved_at",
            "resolution_note",
            "remind_at",
            "created_at",
            "updated_at",
        )
        read_only_fields = (
            "created_by",
            "created_by_name",
            "resolved_at",
            "created_at",
            "updated_at",
        )
        extra_kwargs = {
            "institution": {"required": False, "allow_null": True},
            "content": {"required": False, "allow_blank": True},
        }

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        request = self.context.get("request")
        if request is not None and not is_system_admin(request.user):
            institution_id = request.user.institution_id
            self.fields["institution"].queryset = Institution.objects.filter(
                pk=institution_id
            )
            self.fields["related_contact"].queryset = Contact.objects.filter(
                owner_institution_id=institution_id
            )
            self.fields["related_meeting"].queryset = Meeting.objects.filter(
                institution_id=institution_id
            )

    def get_created_by_name(self, obj):
        return _format_user_name(obj.created_by)

    def get_related_contact_name(self, obj):
        if obj.related_contact is None:
            return None
        return (
            f"{obj.related_contact.first_name} "
            f"{obj.related_contact.last_name or ''}"
        ).strip()

    def validate(self, attrs):
        request = self.context["request"]
        user = request.user
        system_admin = is_system_admin(user)

        institution = attrs.get(
            "institution",
            self.instance.institution
            if self.instance is not None
            else user.institution,
        )

        if not system_admin:
            if institution is None or institution.pk != user.institution_id:
                raise serializers.ValidationError(
                    {
                        "institution": (
                            "Makam notu yalnızca kendi kurumunuzda yönetilebilir."
                        )
                    }
                )
            attrs["institution"] = user.institution
        else:
            if institution is None:
                raise serializers.ValidationError(
                    {"institution": "Kurum seçimi zorunludur."}
                )
            attrs["institution"] = institution

        related_contact = attrs.get(
            "related_contact",
            self.instance.related_contact if self.instance is not None else None,
        )
        if (
            related_contact is not None
            and related_contact.owner_institution_id != institution.pk
        ):
            raise serializers.ValidationError(
                {"related_contact": "İlgili kişi aynı kuruma ait olmalıdır."}
            )

        related_meeting = attrs.get(
            "related_meeting",
            self.instance.related_meeting if self.instance is not None else None,
        )
        if (
            related_meeting is not None
            and related_meeting.institution_id != institution.pk
        ):
            raise serializers.ValidationError(
                {"related_meeting": "İlgili toplantı aynı kuruma ait olmalıdır."}
            )

        return attrs
