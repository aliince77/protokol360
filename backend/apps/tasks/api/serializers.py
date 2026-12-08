from rest_framework import serializers

from apps.accounts.models import User
from apps.accounts.rbac import can_manage_tasks, get_application_role, is_system_admin
from apps.institutions.models import Institution
from apps.tasks.models import Task, TaskComment


def _format_user_name(user):
    if user is None:
        return None
    full_name = f"{user.first_name} {user.last_name}".strip()
    return full_name or user.username


class TaskAssigneeSerializer(serializers.ModelSerializer):
    institution_name = serializers.CharField(
        source="institution.name",
        read_only=True,
        allow_null=True,
    )

    class Meta:
        model = User
        fields = (
            "id",
            "username",
            "first_name",
            "last_name",
            "title",
            "institution",
            "institution_name",
        )


class TaskCommentSerializer(serializers.ModelSerializer):
    author_name = serializers.SerializerMethodField()
    author_role = serializers.SerializerMethodField()
    parent_summary = serializers.SerializerMethodField()

    class Meta:
        model = TaskComment
        fields = (
            "id",
            "task",
            "author",
            "author_name",
            "author_role",
            "parent",
            "parent_summary",
            "progress_percent",
            "comment",
            "created_at",
        )
        read_only_fields = (
            "id",
            "task",
            "author",
            "author_name",
            "author_role",
            "parent_summary",
            "created_at",
        )

    def get_author_name(self, obj):
        return _format_user_name(obj.author)

    def get_author_role(self, obj):
        return get_application_role(obj.author) if obj.author else None

    def get_parent_summary(self, obj):
        if obj.parent is None:
            return None
        return {
            "id": obj.parent_id,
            "author_name": _format_user_name(obj.parent.author),
            "comment": obj.parent.comment[:120],
        }

    def validate_progress_percent(self, value):
        if value is not None and (value < 0 or value > 100):
            raise serializers.ValidationError(
                "İlerleme yüzdesi 0 ile 100 arasında olmalıdır."
            )
        return value


class TaskSerializer(serializers.ModelSerializer):
    institution_name = serializers.CharField(
        source="institution.name",
        read_only=True,
        allow_null=True,
    )
    assigned_to_name = serializers.SerializerMethodField()
    created_by_name = serializers.SerializerMethodField()
    accepted_by_name = serializers.SerializerMethodField()
    comments_count = serializers.IntegerField(read_only=True, default=0)

    class Meta:
        model = Task
        fields = (
            "id",
            "title",
            "description",
            "assigned_to",
            "assigned_to_name",
            "created_by",
            "created_by_name",
            "institution",
            "institution_name",
            "priority",
            "status",
            "due_date",
            "progress_percent",
            "accepted_at",
            "accepted_by",
            "accepted_by_name",
            "comments_count",
            "created_at",
            "updated_at",
        )
        read_only_fields = (
            "created_by",
            "created_by_name",
            "accepted_at",
            "accepted_by",
            "accepted_by_name",
            "comments_count",
            "created_at",
            "updated_at",
        )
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
            self.fields["assigned_to"].queryset = User.objects.filter(
                institution_id=institution_id,
                is_active=True,
            )
        else:
            self.fields["assigned_to"].queryset = User.objects.filter(is_active=True)

    def get_assigned_to_name(self, obj):
        return _format_user_name(obj.assigned_to)

    def get_created_by_name(self, obj):
        return _format_user_name(obj.created_by)

    def get_accepted_by_name(self, obj):
        return _format_user_name(obj.accepted_by)

    def validate(self, attrs):
        request = self.context["request"]
        user = request.user
        system_admin = is_system_admin(user)

        if self.instance is not None and self.instance.status == "cancelled":
            raise serializers.ValidationError(
                {"status": "İptal edilmiş görev değiştirilemez."}
            )
        if attrs.get("status") == "cancelled":
            raise serializers.ValidationError(
                {"status": "Görevi iptal etmek için iptal işlemini kullanın."}
            )

        institution = attrs.get(
            "institution",
            self.instance.institution if self.instance is not None else user.institution,
        )

        if not system_admin:
            if institution is None or institution.pk != user.institution_id:
                raise serializers.ValidationError(
                    {"institution": "Görev yalnızca kendi kurumunuzda yönetilebilir."}
                )
            attrs["institution"] = user.institution
        else:
            if institution is None and attrs.get("assigned_to") is not None:
                institution = attrs["assigned_to"].institution
            if institution is None:
                raise serializers.ValidationError(
                    {"institution": "Kurum seçimi zorunludur."}
                )
            attrs["institution"] = institution

        assigned_to = attrs.get(
            "assigned_to",
            self.instance.assigned_to if self.instance is not None else None,
        )
        if not can_manage_tasks(user):
            if assigned_to is None and self.instance is None:
                assigned_to = user
                attrs["assigned_to"] = user
            elif assigned_to is None or assigned_to.pk != user.pk:
                raise serializers.ValidationError(
                    {"assigned_to": "Yalnızca kendinize görev atayabilirsiniz."}
                )
        if (
            assigned_to is not None
            and institution is not None
            and assigned_to.institution_id != institution.pk
        ):
            raise serializers.ValidationError(
                {
                    "assigned_to": (
                        "Görev yalnızca aynı kurumdaki aktif kullanıcılara atanabilir."
                    )
                }
            )

        return attrs
