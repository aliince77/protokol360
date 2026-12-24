from rest_framework import serializers

from apps.accounts.formatting import format_tr_phone, normalize_tr_title
from apps.visits.models import Visit


class VisitSerializer(serializers.ModelSerializer):
    direction_label = serializers.CharField(
        source="get_direction_display", read_only=True
    )
    status_label = serializers.CharField(
        source="get_status_display", read_only=True
    )
    institution_name = serializers.CharField(
        source="institution.name", read_only=True
    )
    created_by_name = serializers.SerializerMethodField()

    class Meta:
        model = Visit
        fields = (
            "id",
            "institution",
            "institution_name",
            "created_by",
            "created_by_name",
            "contact",
            "direction",
            "direction_label",
            "visitor_name",
            "visitor_title",
            "phone",
            "guest_count",
            "visit_date",
            "visit_time",
            "location",
            "purpose",
            "notes",
            "status",
            "status_label",
            "created_at",
            "updated_at",
        )
        read_only_fields = ("id", "institution", "created_by", "created_at", "updated_at")

    def get_created_by_name(self, obj):
        if obj.created_by is None:
            return None
        full = f"{obj.created_by.first_name} {obj.created_by.last_name}".strip()
        return full or obj.created_by.username

    def validate_visitor_name(self, value):
        cleaned = normalize_tr_title(value or "")
        if len(cleaned) < 2:
            raise serializers.ValidationError(
                "Ziyaretçi / kurum adı en az 2 karakter olmalıdır."
            )
        return cleaned

    def validate(self, attrs):
        if "visitor_title" in attrs and attrs["visitor_title"] is not None:
            attrs["visitor_title"] = normalize_tr_title(attrs["visitor_title"])
        if "location" in attrs and attrs["location"] is not None:
            attrs["location"] = normalize_tr_title(attrs["location"])
        if "phone" in attrs and attrs["phone"] is not None:
            attrs["phone"] = format_tr_phone(attrs["phone"])
        return attrs
