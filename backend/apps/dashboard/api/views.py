from django.utils import timezone

from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.calls.models import CallLog
from apps.meetings.models import Meeting
from apps.tasks.models import Task
from apps.agendas.models import AgendaItem


class DashboardAPIView(APIView):

    permission_classes = [IsAuthenticated]

    def get(self, request):
        today = timezone.localdate()
        today_meetings = Meeting.objects.filter(meeting_date=today).order_by(
            "start_time"
        )
        today_meetings_list = today_meetings.values(
            "id", "title", "meeting_date", "start_time"
        )[:5]

        pending_tasks = Task.objects.filter(
            status="pending"
        ).count()

        callback_calls = CallLog.objects.filter(
            status="callback"
        ).count()

        today_agenda_items = AgendaItem.objects.filter(
            start_datetime__date=today,
            completed=False,
        ).count()

        return Response(
            {
                "today_meetings": today_meetings.count(),
                "today_meetings_list": list(today_meetings_list),
                "pending_tasks": pending_tasks,
                "callback_calls": callback_calls,
                "today_agenda_items": today_agenda_items,
            }
        )
