from django.db.models import Q
from django.utils import timezone

from apps.accounts.rbac import IsApplicationUser, is_system_admin
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.calls.models import CallLog
from apps.meetings.models import Meeting
from apps.tasks.models import Task
from apps.agendas.models import AgendaItem


class DashboardAPIView(APIView):

    permission_classes = [IsApplicationUser]

    def get(self, request):
        today = timezone.localdate()
        today_meetings = Meeting.objects.filter(meeting_date=today).exclude(
            status="cancelled"
        )
        pending_tasks = Task.objects.select_related("assigned_to").filter(
            status__in=["pending", "in_progress"]
        )
        callback_calls = CallLog.objects.filter(status="callback")
        agenda_items = AgendaItem.objects.filter(
            start_datetime__date=today,
            completed=False,
        )

        if not is_system_admin(request.user):
            institution_id = request.user.institution_id
            today_meetings = today_meetings.filter(institution_id=institution_id)
            pending_tasks = pending_tasks.filter(institution_id=institution_id)
            callback_calls = callback_calls.filter(
                contact__owner_institution_id=institution_id
            )
            agenda_items = agenda_items.filter(
                Q(owner_institution_id=institution_id)
                | Q(
                    owner_institution__isnull=True,
                    meeting__institution_id=institution_id,
                )
            )

        today_meetings = today_meetings.order_by("start_time")
        today_meetings_list = today_meetings.values(
            "id", "title", "meeting_date", "start_time"
        )[:5]

        pending_tasks = pending_tasks.order_by("status", "-created_at")
        pending_tasks_list = [
            {
                "id": task.id,
                "title": task.title,
                "status": task.status,
                "priority": task.priority,
                "assigned_to_name": (
                    f"{task.assigned_to.first_name} {task.assigned_to.last_name}".strip()
                    or task.assigned_to.username
                )
                if task.assigned_to
                else None,
            }
            for task in pending_tasks[:5]
        ]

        return Response(
            {
                "today_meetings": today_meetings.count(),
                "today_meetings_list": list(today_meetings_list),
                "pending_tasks": pending_tasks.count(),
                "pending_tasks_list": pending_tasks_list,
                "callback_calls": callback_calls.count(),
                "today_agenda_items": agenda_items.count(),
            }
        )
