from datetime import date, timedelta

from django.db.models import Q
from django.utils import timezone

from apps.accounts.rbac import IsApplicationUser, is_system_admin
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.calls.models import CallLog
from apps.meetings.models import Meeting
from apps.official_notes.models import OfficialNote
from apps.tasks.models import Task
from apps.agendas.models import AgendaItem


def _get_period_bounds(today: date, period: str) -> tuple[date, date] | None:
    if period == "today":
        return today, today
    if period == "week":
        start = today - timedelta(days=today.weekday())
        return start, start + timedelta(days=6)
    if period == "month":
        start = today.replace(day=1)
        end = (start + timedelta(days=32)).replace(day=1) - timedelta(days=1)
        return start, end
    return None


class DashboardAPIView(APIView):

    permission_classes = [IsApplicationUser]

    def get(self, request):
        today = timezone.localdate()
        meetings_range = request.query_params.get("meetings_range", "today")
        tasks_range = request.query_params.get("tasks_range", "all")

        base_meetings = Meeting.objects.all().exclude(status="cancelled")
        today_meetings = base_meetings.filter(meeting_date=today)

        meeting_bounds = _get_period_bounds(today, meetings_range)
        if meeting_bounds:
            scoped_meetings = base_meetings.filter(
                meeting_date__gte=meeting_bounds[0],
                meeting_date__lte=meeting_bounds[1],
            )
        else:
            scoped_meetings = today_meetings

        base_tasks = Task.objects.select_related("assigned_to").filter(
            status__in=["pending", "in_progress"]
        )
        task_bounds = _get_period_bounds(today, tasks_range)
        if task_bounds:
            scoped_tasks = base_tasks.filter(
                due_date__isnull=False,
                due_date__gte=task_bounds[0],
                due_date__lte=task_bounds[1],
            )
        else:
            scoped_tasks = base_tasks

        callback_calls = CallLog.objects.filter(status="callback")
        agenda_items = AgendaItem.objects.filter(
            start_datetime__date=today,
            completed=False,
        )
        official_notes = OfficialNote.objects.filter(is_resolved=False)

        if not is_system_admin(request.user):
            institution_id = request.user.institution_id
            today_meetings = today_meetings.filter(institution_id=institution_id)
            scoped_meetings = scoped_meetings.filter(institution_id=institution_id)
            base_tasks = base_tasks.filter(institution_id=institution_id)
            scoped_tasks = scoped_tasks.filter(institution_id=institution_id)
            official_notes = official_notes.filter(institution_id=institution_id)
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

        scoped_meetings = scoped_meetings.order_by("meeting_date", "start_time")
        today_meetings_list = scoped_meetings.values(
            "id", "title", "meeting_date", "start_time"
        )[:5]

        scoped_tasks = scoped_tasks.order_by("status", "-created_at")
        pending_tasks_list = [
            {
                "id": task.id,
                "title": task.title,
                "status": task.status,
                "priority": task.priority,
                "due_date": task.due_date.isoformat() if task.due_date else None,
                "assigned_to_name": (
                    f"{task.assigned_to.first_name} {task.assigned_to.last_name}".strip()
                    or task.assigned_to.username
                )
                if task.assigned_to
                else None,
            }
            for task in scoped_tasks[:5]
        ]

        official_notes = official_notes.order_by(
            "-is_pinned", "-priority", "-created_at"
        )
        official_notes_list = [
            {
                "id": note.id,
                "title": note.title,
                "content": note.content,
                "priority": note.priority,
                "is_pinned": note.is_pinned,
                "remind_at": note.remind_at.isoformat() if note.remind_at else None,
            }
            for note in official_notes[:5]
        ]

        return Response(
            {
                "today_meetings": today_meetings.count(),
                "meetings_range_count": scoped_meetings.count(),
                "today_meetings_list": list(today_meetings_list),
                "pending_tasks": base_tasks.count(),
                "tasks_range_count": scoped_tasks.count(),
                "pending_tasks_list": pending_tasks_list,
                "callback_calls": callback_calls.count(),
                "today_agenda_items": agenda_items.count(),
                "unresolved_official_notes": official_notes.count(),
                "official_notes_list": official_notes_list,
            }
        )


class DashboardCalendarAPIView(APIView):

    permission_classes = [IsApplicationUser]

    def get(self, request):
        today = timezone.localdate()
        default_start = today.replace(day=1)
        next_month = (default_start + timedelta(days=32)).replace(day=1)
        default_end = next_month - timedelta(days=1)

        start_param = request.query_params.get("start_date")
        end_param = request.query_params.get("end_date")
        try:
            start_date = date.fromisoformat(start_param) if start_param else default_start
            end_date = date.fromisoformat(end_param) if end_param else default_end
        except ValueError:
            return Response(
                {"detail": "Geçersiz tarih formatı. YYYY-MM-DD kullanın."},
                status=400,
            )

        meetings = (
            Meeting.objects.filter(
                meeting_date__gte=start_date,
                meeting_date__lte=end_date,
            )
            .exclude(status="cancelled")
            .order_by("meeting_date", "start_time")
        )
        agendas = AgendaItem.objects.filter(
            start_datetime__date__gte=start_date,
            start_datetime__date__lte=end_date,
        ).order_by("start_datetime")
        tasks = (
            Task.objects.select_related("assigned_to")
            .filter(
                due_date__isnull=False,
                due_date__gte=start_date,
                due_date__lte=end_date,
            )
            .exclude(status="cancelled")
            .order_by("due_date", "-created_at")
        )

        if not is_system_admin(request.user):
            institution_id = request.user.institution_id
            meetings = meetings.filter(institution_id=institution_id)
            agendas = agendas.filter(
                Q(owner_institution_id=institution_id)
                | Q(
                    owner_institution__isnull=True,
                    meeting__institution_id=institution_id,
                )
            )
            tasks = tasks.filter(institution_id=institution_id)

        items = []
        for meeting in meetings:
            local_start = timezone.localtime(meeting.start_time)
            items.append(
                {
                    "id": f"meeting-{meeting.id}",
                    "source_id": meeting.id,
                    "type": "meeting",
                    "title": meeting.title,
                    "date": meeting.meeting_date.isoformat(),
                    "time": local_start.strftime("%H:%M"),
                    "status": meeting.status,
                    "priority": None,
                    "completed": meeting.status == "completed",
                    "subtitle": meeting.location or None,
                }
            )

        for agenda in agendas:
            local_start = timezone.localtime(agenda.start_datetime)
            items.append(
                {
                    "id": f"agenda-{agenda.id}",
                    "source_id": agenda.id,
                    "type": "agenda",
                    "title": agenda.title,
                    "date": local_start.date().isoformat(),
                    "time": local_start.strftime("%H:%M"),
                    "status": "completed" if agenda.completed else "pending",
                    "priority": agenda.priority,
                    "completed": agenda.completed,
                    "subtitle": agenda.description or None,
                }
            )

        for task in tasks:
            assignee_name = None
            if task.assigned_to:
                assignee_name = (
                    f"{task.assigned_to.first_name} {task.assigned_to.last_name}".strip()
                    or task.assigned_to.username
                )
            items.append(
                {
                    "id": f"task-{task.id}",
                    "source_id": task.id,
                    "type": "task",
                    "title": task.title,
                    "date": task.due_date.isoformat(),
                    "time": None,
                    "status": task.status,
                    "priority": task.priority,
                    "completed": task.status == "completed",
                    "subtitle": assignee_name,
                }
            )

        items.sort(key=lambda item: (item["date"], item["time"] or "99:99"))
        return Response(items)
