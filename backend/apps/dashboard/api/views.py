from datetime import date, timedelta

from django.db.models import Q
from django.utils import timezone

from apps.accounts.rbac import IsApplicationUser, can_manage_tasks, is_system_admin
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.calls.models import CallLog
from apps.meetings.models import Meeting, auto_complete_expired_meetings
from apps.official_notes.models import OfficialNote
from apps.tasks.models import Task
from apps.agendas.models import AgendaItem
from apps.visits.models import Visit


def _format_user_name(user):
    if user is None:
        return None
    full_name = f"{user.first_name} {user.last_name}".strip()
    return full_name or user.username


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
        auto_complete_expired_meetings()
        today = timezone.localdate()
        meetings_range = request.query_params.get("meetings_range", "today")
        tasks_range = request.query_params.get("tasks_range", "all")

        active_meeting_q = Q(status__in=["planned", "in_progress"])
        visible_meeting_q = active_meeting_q | Q(
            status="completed", meeting_date=today
        )

        base_meetings = Meeting.objects.filter(visible_meeting_q)
        today_meetings = Meeting.objects.filter(active_meeting_q, meeting_date=today)
        completed_base = Meeting.objects.filter(status="completed")

        meeting_bounds = _get_period_bounds(today, meetings_range)
        if meeting_bounds:
            scoped_meetings = base_meetings.filter(
                meeting_date__gte=meeting_bounds[0],
                meeting_date__lte=meeting_bounds[1],
            )
            scoped_completed_meetings = completed_base.filter(
                meeting_date__gte=meeting_bounds[0],
                meeting_date__lte=meeting_bounds[1],
            )
        else:
            scoped_meetings = today_meetings
            scoped_completed_meetings = completed_base.filter(meeting_date=today)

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
        today_due_tasks = base_tasks.filter(due_date=today)
        today_remind_notes = OfficialNote.objects.select_related("created_by").filter(
            remind_at__date=today,
            is_resolved=False,
        )
        official_notes = OfficialNote.objects.select_related("created_by").filter(
            is_resolved=False
        )

        institution_id = request.user.institution_id
        if not institution_id:
            return Response(
                {
                    "today_meetings": 0,
                    "meetings_range_count": 0,
                    "today_meetings_list": [],
                    "completed_meetings_count": 0,
                    "completed_meetings_list": [],
                    "pending_tasks": 0,
                    "tasks_range_count": 0,
                    "pending_tasks_list": [],
                    "callback_calls": 0,
                    "today_agenda_items": 0,
                    "unresolved_official_notes": 0,
                    "official_notes_list": [],
                    "upcoming_visits_count": 0,
                    "upcoming_visits_list": [],
                    "next_upcoming": None,
                    "today_reminders": [],
                }
            )

        today_meetings = today_meetings.filter(institution_id=institution_id)
        scoped_meetings = scoped_meetings.filter(institution_id=institution_id)
        scoped_completed_meetings = scoped_completed_meetings.filter(
            institution_id=institution_id
        )
        base_tasks = base_tasks.filter(institution_id=institution_id)
        scoped_tasks = scoped_tasks.filter(institution_id=institution_id)
        today_due_tasks = today_due_tasks.filter(institution_id=institution_id)
        if not can_manage_tasks(request.user) and not is_system_admin(request.user):
            own_task_q = Q(assigned_to=request.user) | Q(created_by=request.user)
            base_tasks = base_tasks.filter(own_task_q)
            scoped_tasks = scoped_tasks.filter(own_task_q)
            today_due_tasks = today_due_tasks.filter(own_task_q)
        today_remind_notes = today_remind_notes.filter(
            institution_id=institution_id
        )
        official_notes = official_notes.filter(institution_id=institution_id)
        callback_calls = callback_calls.filter(
            contact__owner_institution_id=institution_id
        )

        scoped_meetings = scoped_meetings.order_by("meeting_date", "start_time")
        today_meetings_list = scoped_meetings.values(
            "id", "entry_type", "title", "meeting_date", "start_time", "status"
        )[:50]
        scoped_completed_meetings = scoped_completed_meetings.order_by(
            "-meeting_date", "-start_time"
        )
        completed_meetings_list = scoped_completed_meetings.values(
            "id", "entry_type", "title", "meeting_date", "start_time", "status"
        )[:50]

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
            for task in scoped_tasks[:50]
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
                "created_by": note.created_by_id,
                "created_by_name": _format_user_name(note.created_by),
            }
            for note in official_notes[:50]
        ]

        today_meetings = today_meetings.order_by("start_time")
        now = timezone.now()
        next_meeting = (
            today_meetings.filter(start_time__gte=now)
            .exclude(status="completed")
            .first()
        )
        next_upcoming = (
            {
                "id": next_meeting.id,
                "entry_type": next_meeting.entry_type,
                "title": next_meeting.title,
                "start_time": next_meeting.start_time.isoformat(),
                "location": next_meeting.location or None,
            }
            if next_meeting
            else None
        )

        today_reminders = [
            {
                "id": note.id,
                "title": note.title,
                "content": note.content,
                "priority": note.priority,
                "remind_at": note.remind_at.isoformat(),
                "created_by": note.created_by_id,
                "created_by_name": _format_user_name(note.created_by),
            }
            for note in today_remind_notes.order_by("-priority", "remind_at")
        ]

        upcoming_visits = Visit.objects.filter(
            institution_id=institution_id,
            status=Visit.STATUS_PLANNED,
            visit_date__gte=today,
        ).order_by("visit_date", "visit_time", "-created_at")
        upcoming_visits_list = [
            {
                "id": visit.id,
                "direction": visit.direction,
                "direction_label": visit.get_direction_display(),
                "visitor_name": visit.visitor_name,
                "visitor_title": visit.visitor_title or None,
                "guest_count": visit.guest_count,
                "visit_date": visit.visit_date.isoformat(),
                "visit_time": visit.visit_time.strftime("%H:%M") if visit.visit_time else None,
                "location": visit.location or None,
                "status": visit.status,
            }
            for visit in upcoming_visits[:50]
        ]

        return Response(
            {
                "today_meetings": today_meetings.count(),
                "meetings_range_count": scoped_meetings.count(),
                "today_meetings_list": list(today_meetings_list),
                "completed_meetings_count": scoped_completed_meetings.count(),
                "completed_meetings_list": list(completed_meetings_list),
                "pending_tasks": base_tasks.count(),
                "tasks_range_count": scoped_tasks.count(),
                "pending_tasks_list": pending_tasks_list,
                "callback_calls": callback_calls.count(),
                "today_agenda_items": (
                    today_meetings.count()
                    + today_due_tasks.count()
                    + today_remind_notes.count()
                ),
                "unresolved_official_notes": official_notes.count(),
                "official_notes_list": official_notes_list,
                "upcoming_visits_count": upcoming_visits.count(),
                "upcoming_visits_list": upcoming_visits_list,
                "next_upcoming": next_upcoming,
                "today_reminders": today_reminders,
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

        now = timezone.now()
        meetings = (
            Meeting.objects.filter(
                meeting_date__gte=start_date,
                meeting_date__lte=end_date,
                end_time__gt=now,
            )
            .exclude(status__in=["cancelled", "completed"])
            .order_by("meeting_date", "start_time")
        )
        official_notes = (
            OfficialNote.objects.select_related("created_by")
            .filter(
                is_resolved=False,
                remind_at__isnull=False,
                remind_at__date__gte=start_date,
                remind_at__date__lte=end_date,
            )
            .order_by("remind_at")
        )
        tasks = (
            Task.objects.select_related("assigned_to")
            .filter(
                status__in=["pending", "in_progress"],
                due_date__isnull=False,
                due_date__gte=start_date,
                due_date__lte=end_date,
            )
            .order_by("due_date", "-created_at")
        )

        institution_id = request.user.institution_id
        if not institution_id:
            return Response([])

        meetings = meetings.filter(institution_id=institution_id)
        official_notes = official_notes.filter(institution_id=institution_id)
        tasks = tasks.filter(institution_id=institution_id)
        if not can_manage_tasks(request.user) and not is_system_admin(request.user):
            tasks = tasks.filter(
                Q(assigned_to=request.user) | Q(created_by=request.user)
            )

        items = []
        for meeting in meetings:
            local_start = timezone.localtime(meeting.start_time)
            items.append(
                {
                    "id": f"meeting-{meeting.id}",
                    "source_id": meeting.id,
                    "type": "meeting",
                    "entry_type": meeting.entry_type,
                    "title": meeting.title,
                    "date": meeting.meeting_date.isoformat(),
                    "time": local_start.strftime("%H:%M"),
                    "status": meeting.status,
                    "priority": None,
                    "completed": meeting.status == "completed",
                    "subtitle": meeting.location or None,
                }
            )

        for note in official_notes:
            local_remind = timezone.localtime(note.remind_at)
            items.append(
                {
                    "id": f"official_note-{note.id}",
                    "source_id": note.id,
                    "type": "official_note",
                    "title": note.title,
                    "date": local_remind.date().isoformat(),
                    "time": local_remind.strftime("%H:%M"),
                    "status": "resolved" if note.is_resolved else "pending",
                    "priority": note.priority,
                    "completed": note.is_resolved,
                    "subtitle": note.content or None,
                    "created_by": note.created_by_id,
                    "created_by_name": _format_user_name(note.created_by),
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

        visits = Visit.objects.filter(
            institution_id=institution_id,
            status=Visit.STATUS_PLANNED,
            visit_date__gte=start_date,
            visit_date__lte=end_date,
        ).order_by("visit_date", "visit_time")
        for visit in visits:
            items.append(
                {
                    "id": f"visit-{visit.id}",
                    "source_id": visit.id,
                    "type": "visit",
                    "entry_type": visit.direction,
                    "title": visit.visitor_name,
                    "date": visit.visit_date.isoformat(),
                    "time": visit.visit_time.strftime("%H:%M") if visit.visit_time else None,
                    "status": visit.status,
                    "priority": None,
                    "completed": visit.status == "completed",
                    "subtitle": visit.location or visit.visitor_title or None,
                }
            )

        items.sort(key=lambda item: (item["date"], item["time"] or "99:99"))
        return Response(items)
