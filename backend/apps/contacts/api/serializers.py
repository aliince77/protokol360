from rest_framework import serializers
from apps.accounts.formatting import (
    format_tr_phone,
    normalize_tr_title,
    normalize_tr_upper,
)
from apps.contacts.models import Contact


class ContactSerializer(serializers.ModelSerializer):
    category_name = serializers.CharField(
        source="category.name",
        read_only=True,
        default=None,
    )

    class Meta:
        model = Contact
        fields = (
            "id",
            "first_name",
            "last_name",
            "title",
            "email",
            "phone",
            "mobile_phone",
            "notes",
            "is_favorite",
            "is_active",
            "created_at",
            "updated_at",
            "category",
            "category_name",
            "institution_name",
            "owner_institution",
        )
        read_only_fields = ("id", "created_at", "updated_at")

    def validate(self, attrs):
        if "first_name" in attrs:
            attrs["first_name"] = normalize_tr_title(attrs["first_name"])
        if "last_name" in attrs and attrs["last_name"] is not None:
            attrs["last_name"] = normalize_tr_upper(attrs["last_name"]) or None
        if "title" in attrs and attrs["title"] is not None:
            attrs["title"] = normalize_tr_title(attrs["title"]) or None
        if "institution_name" in attrs and attrs["institution_name"] is not None:
            attrs["institution_name"] = (
                normalize_tr_title(attrs["institution_name"]) or None
            )
        if "phone" in attrs and attrs["phone"] is not None:
            attrs["phone"] = format_tr_phone(attrs["phone"]) or None
        if "mobile_phone" in attrs and attrs["mobile_phone"] is not None:
            attrs["mobile_phone"] = format_tr_phone(attrs["mobile_phone"]) or None
        return attrs
