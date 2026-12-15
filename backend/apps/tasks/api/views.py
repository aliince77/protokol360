from django.db.models import Count, Q
from django.utils import timezone
from rest_framework import filters, status, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.permissions import SAFE_METHODS
from rest_framework.response import Response

from apps.accounts.models import User
from apps.accounts.rbac import (
    CanManageTasks,
    IsApplicationUser,
    can_manage_tasks,
    is_system_admin,
    scope_to_institution,
)
from apps.notifications.models import Notification
from apps.notifications.push import send_web_push_to_users
from apps.tasks.api.serializers import (
    TaskAssigneeSerializer,
    TaskCommentSerializer,
    TaskSerializer,
)
from apps.tasks.models import Task


class TaskViewSet(viewsets.ModelViewSet):
    serializer_class = TaskSerializer
    queryset = Task.objects.select_related(
        "institution", "assigned_to", "created_by", "accepted_by"
    ).annotate(comments_count=Count("comments"))
    http_method_names = ["get", "post", "put", "patch", "head", "options"]
    filter_backends = [filters.SearchFilter, filters.OrderingFilter]
    search_fields = [
        "title",
        "description",
        "assigned_to__first_name",
        "assigned_to__last_name",
        "assigned_to__username",
        "institution__name",
    ]
    ordering_fields = ["status", "priority", "created_at", "updated_at", "title"]
    ordering = ["status", "-created_at"]

    def get_permissions(self):
        if self.action in {
            "list",
            "retrieve",
            "create",
            "update",
            "partial_update",
            "cancel",
            "accept",
            "assignees",
            "comments",
        }:
            return [IsApplicationUser()]
        if self.request.method in SAFE_METHODS:
            return [IsApplicationUser()]
        return [IsApplicationUser(), CanManageTasks()]

    def get_queryset(self):
        queryset = scope_to_institution(
            super().get_queryset(),
            self.request.user,
            "institution_id",
        )
        if not can_manage_tasks(self.request.user):
            queryset = queryset.filter(
                Q(assigned_to=self.request.user) | Q(created_by=self.request.user)
            )
        status_param = self.request.query_params.get("status")
        if status_param:
            queryset = queryset.filter(status=status_param)

        priority_param = self.request.query_params.get("priority")
        if priority_param:
            queryset = queryset.filter(priority=priority_param)

        assigned_to_param = self.request.query_params.get("assigned_to")
        if assigned_to_param == "me":
            queryset = queryset.filter(assigned_to=self.request.user)
        elif assigned_to_param and assigned_to_param.isdigit():
            queryset = queryset.filter(assigned_to_id=int(assigned_to_param))

        return queryset

    def perform_create(self, serializer):
        if is_system_admin(self.request.user):
            task = serializer.save(created_by=self.request.user)
        elif not can_manage_tasks(self.request.user):
            task = serializer.save(
                created_by=self.request.user,
                institution=self.request.user.institution,
                assigned_to=self.request.user,
            )
        else:
            task = serializer.save(
                created_by=self.request.user,
                institution=self.request.user.institution,
            )
        if task.assigned_to and task.assigned_to_id != self.request.user.pk:
            Notification.objects.create(
                recipient=task.assigned_to,
                institution=task.institution,
                title="Yeni görev atandı",
                message=task.title,
                link="/tasks",
            )
            send_web_push_to_users(
                [task.assigned_to_id],
                title="Yeni görev atandı",
                body=task.title,
                url="/tasks",
            )

    def update(self, request, *args, **kwargs):
        if not kwargs.get("partial", False):
            task = self.get_object()
            if not can_manage_tasks(request.user) and task.created_by_id != request.user.pk:
                raise PermissionDenied(
                    "Yalnızca kendi oluşturduğunuz görevleri düzenleyebilirsiniz."
                )
        return super().update(request, *args, **kwargs)

    def _record_task_acceptance(self, task, actor):
        now = timezone.now()
        task.status = "in_progress"
        task.accepted_at = now
        task.accepted_by = actor
        task.save(update_fields=["status", "accepted_at", "accepted_by", "updated_at"])

        if task.created_by and task.created_by_id != actor.pk:
            local_dt = timezone.localtime(now)
            actor_name = (
                f"{actor.first_name} {actor.last_name}".strip() or actor.username
            )
            acceptance_msg = (
                f"{actor_name} isimli kullanıcı kendisine atanan "
                f"'{task.title}' görevini {local_dt.strftime('%d.%m.%Y')} tarihinde "
                f"saat {local_dt.strftime('%H:%M')}'te kabul etti."
            )
            Notification.objects.create(
                recipient=task.created_by,
                institution=task.institution,
                title="Görev Kabul Edildi",
                message=acceptance_msg,
                link="/tasks",
            )
            send_web_push_to_users(
                [task.created_by_id],
                title="Görev Kabul Edildi",
                body=acceptance_msg,
                url="/tasks",
            )

    def partial_update(self, request, *args, **kwargs):
        task = self.get_object()
        was_pending = task.status == "pending"
        if not can_manage_tasks(request.user):
            is_owner = task.created_by_id == request.user.pk
            is_assignee = task.assigned_to_id == request.user.pk
            if not is_owner and not is_assignee:
                raise PermissionDenied(
                    "Yalnızca size atanan görevlerin durumunu güncelleyebilirsiniz."
                )
            if not is_owner:
                disallowed_fields = set(request.data.keys()) - {"status"}
                if disallowed_fields:
                    raise PermissionDenied(
                        "Atanan görevlerde yalnızca görev durumunu güncelleyebilirsiniz."
                    )
                if request.data.get("status") == "cancelled":
                    raise PermissionDenied("Görevi iptal etme yetkiniz yok.")

        response = super().partial_update(request, *args, **kwargs)
        if (
            was_pending
            and request.data.get("status") == "in_progress"
            and task.assigned_to_id == request.user.pk
            and task.accepted_at is None
        ):
            task.refresh_from_db()
            self._record_task_acceptance(task, request.user)
            return Response(self.get_serializer(task).data, status=status.HTTP_200_OK)
        return response

    @action(detail=True, methods=["post"], url_path="accept")
    def accept(self, request, pk=None):
        task = self.get_object()
        if task.assigned_to_id != request.user.pk:
            raise PermissionDenied("Bu görevi yalnızca atanan kullanıcı kabul edebilir.")
        if task.status != "pending":
            raise ValidationError(
                {"status": "Yalnızca beklemede olan görevler kabul edilebilir."}
            )
        self._record_task_acceptance(task, request.user)
        return Response(self.get_serializer(task).data, status=status.HTTP_200_OK)

    @action(detail=True, methods=["post"])
    def cancel(self, request, pk=None):
        task = self.get_object()
        if not can_manage_tasks(request.user) and task.created_by_id != request.user.pk:
            raise PermissionDenied(
                "Yalnızca kendi oluşturduğunuz görevleri iptal edebilirsiniz."
            )
        if task.status in {"completed", "cancelled"}:
            raise ValidationError(
                {"status": "Tamamlanmış veya iptal edilmiş görev iptal edilemez."}
            )

        task.status = "cancelled"
        task.save(update_fields=["status", "updated_at"])
        return Response(self.get_serializer(task).data, status=status.HTTP_200_OK)

    @action(detail=True, methods=["get", "post"], url_path="comments")
    def comments(self, request, pk=None):
        task = self.get_object()
        if request.method == "GET":
            comments = task.comments.select_related(
                "author", "parent", "parent__author"
            ).prefetch_related("author__groups").all()
            serializer = TaskCommentSerializer(comments, many=True)
            return Response(serializer.data)

        if not can_manage_tasks(request.user) and (
            task.assigned_to_id != request.user.pk
            and task.created_by_id != request.user.pk
        ):
            raise PermissionDenied(
                "Yalnızca yöneticiler veya görevin ilgili kullanıcısı yorum ekleyebilir."
            )

        serializer = TaskCommentSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        parent = serializer.validated_data.get("parent")
        if parent is not None and parent.task_id != task.pk:
            raise ValidationError(
                {"parent": "Yanıtlanan yorum bu göreve ait olmalıdır."}
            )

        comment_obj = serializer.save(task=task, author=request.user)
        if comment_obj.progress_percent is not None:
            task.progress_percent = comment_obj.progress_percent
            update_fields = ["progress_percent", "updated_at"]
            if (
                task.status == "pending"
                and comment_obj.progress_percent > 0
                and request.user.pk == task.assigned_to_id
            ):
                task.status = "in_progress"
                update_fields.append("status")
            task.save(update_fields=update_fields)

        actor_name = (
            f"{request.user.first_name} {request.user.last_name}".strip()
            or request.user.username
        )
        recipients: set[int] = set()
        if request.user.pk == task.assigned_to_id:
            if task.created_by_id:
                recipients.add(task.created_by_id)
        else:
            if task.assigned_to_id:
                recipients.add(task.assigned_to_id)
        if parent is not None and parent.author_id:
            recipients.add(parent.author_id)
        recipients.discard(request.user.pk)

        if recipients:
            if parent is not None:
                notif_title = "Görev Yanıtı"
                notif_msg = (
                    f"{actor_name}, '{task.title}' görevi için yanıt yazdı: "
                    f"{comment_obj.comment[:140]}"
                )
            elif comment_obj.progress_percent is not None:
                notif_title = f"Görev İlerlemesi (%{comment_obj.progress_percent})"
                notif_msg = (
                    f"{actor_name}, '{task.title}' görevi için durum güncelledi: "
                    f"{comment_obj.comment[:140]}"
                )
            else:
                notif_title = "Görev Durum Güncellemesi"
                notif_msg = (
                    f"{actor_name}, '{task.title}' görevi için açıklama ekledi: "
                    f"{comment_obj.comment[:140]}"
                )
            Notification.objects.bulk_create(
                [
                    Notification(
                        recipient_id=uid,
                        institution=task.institution,
                        title=notif_title,
                        message=notif_msg,
                        link="/tasks",
                    )
                    for uid in recipients
                ]
            )
            send_web_push_to_users(
                recipients,
                title=notif_title,
                body=notif_msg,
                url="/tasks",
            )

        return Response(serializer.data, status=status.HTTP_201_CREATED)

    @action(detail=False, methods=["get"])
    def assignees(self, request):
        if not can_manage_tasks(request.user):
            serializer = TaskAssigneeSerializer([request.user], many=True)
            return Response(serializer.data)
        users = (
            User.objects.select_related("institution")
            .filter(is_active=True)
            .order_by("first_name", "last_name", "username")
        )
        institution_param = request.query_params.get("institution")
        if is_system_admin(request.user):
            if institution_param and institution_param.isdigit():
                users = users.filter(institution_id=int(institution_param))
            elif request.user.institution_id:
                users = users.filter(institution_id=request.user.institution_id)
        else:
            users = scope_to_institution(users, request.user, "institution_id")
        serializer = TaskAssigneeSerializer(users, many=True)
        return Response(serializer.data)
