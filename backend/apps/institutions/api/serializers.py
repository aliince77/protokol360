import io
import os
from PIL import Image, ImageOps
from django.core.files.base import ContentFile
from rest_framework import serializers

from apps.accounts.formatting import format_tr_phone, normalize_tr_upper
from apps.institutions.models import Institution


def resize_institution_logo(uploaded_file, max_size: tuple[int, int] = (256, 256)) -> ContentFile:
    """Proportionally resize and optimize an uploaded institution logo as PNG."""
    image = Image.open(uploaded_file)
    image = ImageOps.exif_transpose(image)
    if image.mode not in ("RGBA", "RGB"):
        image = image.convert("RGBA")
    image.thumbnail(max_size, Image.Resampling.LANCZOS)

    buffer = io.BytesIO()
    image.save(buffer, format="PNG", optimize=True)
    stem = os.path.splitext(getattr(uploaded_file, "name", "logo") or "logo")[0]
    return ContentFile(buffer.getvalue(), name=f"{stem}.png")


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
            "logo",
            "is_active",
            "created_at",
            "updated_at",
        )
        read_only_fields = ("created_at", "updated_at")

    def validate_logo(self, value):
        if value:
            return resize_institution_logo(value)
        return value

    def validate(self, attrs):
        if "name" in attrs and attrs["name"]:
            attrs["name"] = normalize_tr_upper(attrs["name"])
        if "phone" in attrs and attrs["phone"]:
            attrs["phone"] = format_tr_phone(attrs["phone"])
        return attrs
