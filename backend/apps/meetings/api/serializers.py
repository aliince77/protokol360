from django.db import transaction
from rest_framework import serializers

from apps.accounts.formatting import normalize_tr_title
from apps.accounts.rbac import is_system_admin
from apps.contacts.models import Contact
from apps.institutions.models import Institution
from apps.meetings.models import Meeting, MeetingParticipant


class MeetingParticipantSerializer(serializers.ModelSerializer):
    class Meta:
        model = Contact
        fields = ("id", "first_name", "last_name", "title")


class MeetingSerializer(serializers.ModelSerializer):
    institution_name = serializers.CharField(
        source="institution.name",
        read_only=True,
        allow_null=True,
    )
    participants = serializers.PrimaryKeyRelatedField(
        many=True,
        queryset=Contact.objects.all(),
        required=False,
        write_only=True,
    )
    participant_contacts = serializers.SerializerMethodField()

    class Meta:
        model = Meeting
        fields = (
            "id",
            "entry_type",
            "title",
            "institution",
            "institution_name",
            "location",
            "agenda",
            "notes",
            "meeting_date",
            "start_time",
            "end_time",
            "status",
            "participants",
            "participant_contacts",
            "created_by",
            "created_at",
            "updated_at",
        )
        read_only_fields = ("created_by", "created_at", "updated_at")
        extra_kwargs = {
            "institution": {"required": False, "allow_null": True},
        }

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        request = self.context.get("request")
        if request is not None and not is_system_admin(request.user):
            institution_id = request.user.institution_id
            self.fields["institution"].queryset = Institution.objects.filter(
                pk=institution_id
            )
            self.fields["participants"].child_relation.queryset = (
                Contact.objects.filter(owner_institution_id=institution_id)
            )

    def get_participant_contacts(self, meeting):
        contacts = Contact.objects.filter(
            meeting_participations__meeting=meeting
        ).order_by("last_name", "first_name")
        request = self.context.get("request")
        if request is not None and not is_system_admin(request.user):
            contacts = contacts.filter(
                owner_institution_id=request.user.institution_id
            )
        return MeetingParticipantSerializer(contacts, many=True).data

    def validate_participants(self, contacts):
        contact_ids = [contact.pk for contact in contacts]
        if len(contact_ids) != len(set(contact_ids)):
            raise serializers.ValidationError(
                "Aynı kişi toplantıya birden fazla kez eklenemez."
            )
        return contacts

    def validate(self, attrs):
        request = self.context["request"]
        user = request.user
        system_admin = is_system_admin(user)
        if self.instance is not None and self.instance.status == "cancelled":
            raise serializers.ValidationError(
                {"status": "İptal edilmiş toplantı değiştirilemez."}
            )
        if attrs.get("status") == "cancelled":
            raise serializers.ValidationError(
                {"status": "Toplantıyı iptal etmek için iptal işlemini kullanın."}
            )

        institution = attrs.get(
            "institution",
            self.instance.institution if self.instance is not None else user.institution,
        )

        if not system_admin:
            if institution is None or institution.pk != user.institution_id:
                raise serializers.ValidationError(
                    {"institution": "Toplantı yalnızca kendi kurumunuzda yönetilebilir."}
                )
            attrs["institution"] = user.institution
        else:
            if institution is None:
                raise serializers.ValidationError(
                    {"institution": "Kurum seçimi zorunludur."}
                )
            attrs["institution"] = institution

        start_time = attrs.get(
            "start_time",
            self.instance.start_time if self.instance is not None else None,
        )
        end_time = attrs.get(
            "end_time",
            self.instance.end_time if self.instance is not None else None,
        )
        if start_time is not None and end_time is not None and end_time <= start_time:
            raise serializers.ValidationError(
                {"end_time": "Bitiş zamanı başlangıç zamanından sonra olmalıdır."}
            )

        participants_provided = "participants" in attrs
        institution_changed = (
            self.instance is not None
            and institution is not None
            and institution.pk != self.instance.institution_id
        )
        contacts = attrs.get("participants")
        if (
            contacts is None
            and institution_changed
            and self.instance is not None
        ):
            contacts = Contact.objects.filter(
                meeting_participations__meeting=self.instance
            )
        if institution is not None and (participants_provided or institution_changed):
            if any(
                contact.owner_institution_id != institution.pk
                for contact in contacts
            ):
                raise serializers.ValidationError(
                    {
                        "participants": (
                            "Katılımcılar toplantının kayıt sahibi kurumunda olmalıdır."
                        )
                    }
                )

        if "title" in attrs and attrs["title"]:
            attrs["title"] = normalize_tr_title(attrs["title"])
        if "location" in attrs and attrs["location"]:
            attrs["location"] = normalize_tr_title(attrs["location"])

        return attrs

    @transaction.atomic
    def create(self, validated_data):
        contacts = validated_data.pop("participants", [])
        meeting = Meeting.objects.create(**validated_data)
        MeetingParticipant.objects.bulk_create(
            [
                MeetingParticipant(meeting=meeting, contact=contact)
                for contact in contacts
            ]
        )
        return meeting

    @transaction.atomic
    def update(self, instance, validated_data):
        contacts = validated_data.pop("participants", None)
        for field, value in validated_data.items():
            setattr(instance, field, value)
        instance.save()

        if contacts is not None:
            MeetingParticipant.objects.filter(meeting=instance).delete()
            MeetingParticipant.objects.bulk_create(
                [
                    MeetingParticipant(meeting=instance, contact=contact)
                    for contact in contacts
                ]
            )

        return instance
