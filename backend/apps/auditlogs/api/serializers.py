from rest_framework import serializers

from apps.auditlogs.models import AuditLog


class AuditLogSerializer(serializers.ModelSerializer):
    user_name = serializers.SerializerMethodField()
    user_email = serializers.CharField(source="user.username", read_only=True, default="")
    institution_name = serializers.CharField(
        source="institution.name", read_only=True, default=""
    )

    class Meta:
        model = AuditLog
        fields = (
            "id",
            "user",
            "user_name",
            "user_email",
            "institution",
            "institution_name",
            "action",
            "model_name",
            "object_id",
            "object_repr",
            "description",
            "ip_address",
            "user_agent",
            "created_at",
        )

    def get_user_name(self, obj):
        if obj.user is None:
            return "Sistem"
        return obj.user.get_full_name() or obj.user.username
