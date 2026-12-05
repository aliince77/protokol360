from rest_framework import serializers

from apps.accounts.formatting import format_tr_phone, normalize_tr_upper
from apps.institutions.models import Institution


class InstitutionSerializer(serializers.ModelSerializer):
    class Meta:
        model = Institution
        fields = (
            "id",
            "name",
            "short_name",
            "phone",
            "email",
            "address",
            "is_active",
            "created_at",
            "updated_at",
        )
        read_only_fields = ("created_at", "updated_at")

    def validate(self, attrs):
        if "name" in attrs and attrs["name"]:
            attrs["name"] = normalize_tr_upper(attrs["name"])
        if "phone" in attrs and attrs["phone"]:
            attrs["phone"] = format_tr_phone(attrs["phone"])
        return attrs
