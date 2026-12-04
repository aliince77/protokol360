from rest_framework import serializers

from apps.accounts.rbac import is_system_admin
from apps.agendas.models import AgendaItem
from apps.institutions.models import Institution
from apps.meetings.models import Meeting


class AgendaItemSerializer(serializers.ModelSerializer):
    owner_institution_name = serializers.CharField(
        source="owner_institution.name",
        read_only=True,
        allow_null=True,
    )
    meeting_title = serializers.CharField(
        source="meeting.title",
        read_only=True,
        allow_null=True,
    )

    class Meta:
        model = AgendaItem
        fields = (
            "id",
            "title",
            "description",
            "start_datetime",
            "end_datetime",
            "priority",
            "meeting",
            "meeting_title",
            "owner_institution",
            "owner_institution_name",
            "completed",
            "created_at",
            "updated_at",
        )
        read_only_fields = ("created_at", "updated_at")
        extra_kwargs = {
            "owner_institution": {"required": False, "allow_null": True},
        }

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        request = self.context.get("request")
        if request is not None and not is_system_admin(request.user):
            institution_id = request.user.institution_id
            self.fields["owner_institution"].queryset = Institution.objects.filter(
                pk=institution_id
            )
            self.fields["meeting"].queryset = Meeting.objects.filter(
                institution_id=institution_id
            )

    def validate(self, attrs):
        request = self.context["request"]
        user = request.user
        system_admin = is_system_admin(user)

        institution = attrs.get(
            "owner_institution",
            self.instance.owner_institution
            if self.instance is not None
            else user.institution,
        )

        if not system_admin:
            if institution is None or institution.pk != user.institution_id:
                raise serializers.ValidationError(
                    {
                        "owner_institution": (
                            "Ajanda kaydı yalnızca kendi kurumunuzda yönetilebilir."
                        )
                    }
                )
            attrs["owner_institution"] = user.institution
        else:
            if institution is None and attrs.get("meeting") is not None:
                institution = attrs["meeting"].institution
            if institution is None:
                raise serializers.ValidationError(
                    {"owner_institution": "Kurum seçimi zorunludur."}
                )
            attrs["owner_institution"] = institution

        meeting = attrs.get(
            "meeting",
            self.instance.meeting if self.instance is not None else None,
        )
        if (
            meeting is not None
            and institution is not None
            and meeting.institution_id != institution.pk
        ):
            raise serializers.ValidationError(
                {"meeting": "Toplantı yalnızca aynı kuruma ait olabilir."}
            )

        start_datetime = attrs.get(
            "start_datetime",
            self.instance.start_datetime if self.instance is not None else None,
        )
        end_datetime = attrs.get(
            "end_datetime",
            self.instance.end_datetime if self.instance is not None else None,
        )
        if (
            start_datetime is not None
            and end_datetime is not None
            and end_datetime <= start_datetime
        ):
            raise serializers.ValidationError(
                {"end_datetime": "Bitiş zamanı başlangıç zamanından sonra olmalıdır."}
            )

        return attrs
