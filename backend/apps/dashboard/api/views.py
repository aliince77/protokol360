from rest_framework.views import APIView
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from apps.calls.models import CallLog
from apps.meetings.models import Meeting
from apps.tasks.models import Task
from apps.agendas.models import AgendaItem


class DashboardAPIView(APIView):

    permission_classes = [IsAuthenticated]

    def get(self, request):

        today_meetings = Meeting.objects.filter(
            status="planned"
        ).count()

        pending_tasks = Task.objects.filter(
            status="pending"
        ).count()

        callback_calls = CallLog.objects.filter(
            status="callback"
        ).count()

        today_agenda_items = AgendaItem.objects.filter(
            completed=False
        ).count()

        return Response({
            "today_meetings": today_meetings,
            "pending_tasks": pending_tasks,
            "callback_calls": callback_calls,
            "today_agenda_items": today_agenda_items,
        })
