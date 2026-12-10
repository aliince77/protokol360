from rest_framework import serializers

from apps.accounts.models import User
from apps.accounts.rbac import get_application_role
from apps.chat.models import ChatMessage, ChatTemplate


def _format_user_name(user: User | None) -> str | None:
    if user is None:
        return None
    full_name = f"{user.first_name} {user.last_name}".strip()
    return full_name or user.username


class ChatPeerSerializer(serializers.ModelSerializer):
    full_name = serializers.SerializerMethodField()
    role = serializers.SerializerMethodField()
    photo = serializers.SerializerMethodField()

    class Meta:
        model = User
        fields = (
            "id",
            "username",
            "full_name",
            "title",
            "role",
            "photo",
        )

    def get_full_name(self, obj):
        return _format_user_name(obj)

    def get_role(self, obj):
        return get_application_role(obj)

    def get_photo(self, obj):
        if not obj.photo:
            return None
        request = self.context.get("request")
        url = obj.photo.url
        return request.build_absolute_uri(url) if request is not None else url


class ChatMessageSerializer(serializers.ModelSerializer):
    sender_name = serializers.SerializerMethodField()
    sender_role = serializers.SerializerMethodField()
    recipient_name = serializers.SerializerMethodField()

    class Meta:
        model = ChatMessage
        fields = (
            "id",
            "institution",
            "sender",
            "sender_name",
            "sender_role",
            "recipient",
            "recipient_name",
            "is_broadcast",
            "is_urgent",
            "body",
            "is_read",
            "created_at",
        )
        read_only_fields = (
            "id",
            "institution",
            "sender",
            "sender_name",
            "sender_role",
            "recipient_name",
            "is_read",
            "created_at",
        )

    def get_sender_name(self, obj):
        return _format_user_name(obj.sender)

    def get_sender_role(self, obj):
        return get_application_role(obj.sender) if obj.sender else None

    def get_recipient_name(self, obj):
        return _format_user_name(obj.recipient)


class ChatTemplateSerializer(serializers.ModelSerializer):
    class Meta:
        model = ChatTemplate
        fields = ("id", "text", "created_at")
        read_only_fields = ("id", "created_at")

    def validate_text(self, value):
        cleaned = " ".join((value or "").strip().split())
        if not cleaned:
            raise serializers.ValidationError("Hazır mesaj metni boş olamaz.")
        return cleaned


class ChatMessageCreateSerializer(serializers.Serializer):
    body = serializers.CharField(allow_blank=False, trim_whitespace=True)
    recipient = serializers.IntegerField(required=False, allow_null=True)
    recipient_ids = serializers.ListField(
        child=serializers.IntegerField(),
        required=False,
        allow_empty=True,
    )
    is_broadcast = serializers.BooleanField(required=False, default=False)
    is_urgent = serializers.BooleanField(required=False, default=False)
