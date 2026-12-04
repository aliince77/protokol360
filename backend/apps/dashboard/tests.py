from datetime import timedelta

from django.contrib.auth import get_user_model
from django.utils import timezone
from rest_framework import status
from rest_framework.test import APITestCase

from apps.agendas.models import AgendaItem
from apps.calls.models import CallLog
from apps.contacts.models import Contact
from apps.institutions.models import Institution
from apps.meetings.models import Meeting
from apps.tasks.models import Task


class DashboardApiTests(APITestCase):
    def setUp(self):
        self.user = get_user_model().objects.create_user(
            username="dashboard-test-user"
        )
        self.client.force_authenticate(user=self.user)
        self.today = timezone.localdate()
        self.now = timezone.now()
        self.institution = Institution.objects.create(
            name="Dashboard Test Institution"
        )

    def test_dashboard_returns_metrics_and_todays_meeting_list(self):
        for index in range(6):
            start_time = self.now + timedelta(minutes=index)
            Meeting.objects.create(
                title=f"Toplantı {index + 1}",
                meeting_date=self.today,
                start_time=start_time,
                end_time=start_time + timedelta(minutes=30),
                status="completed" if index == 0 else "planned",
            )

        future_time = self.now + timedelta(days=1)
        Meeting.objects.create(
            title="Yarının toplantısı",
            meeting_date=self.today + timedelta(days=1),
            start_time=future_time,
            end_time=future_time + timedelta(minutes=30),
        )
        contact = Contact.objects.create(first_name="Test")
        CallLog.objects.create(
            contact=contact,
            created_by=self.user,
            call_type="incoming",
            status="callback",
        )
        Task.objects.create(
            title="Bekleyen görev",
            created_by=self.user,
            institution=self.institution,
            status="pending",
        )
        AgendaItem.objects.create(
            title="Bugünkü ajanda",
            start_datetime=self.now,
            completed=False,
        )
        AgendaItem.objects.create(
            title="Yarının ajandası",
            start_datetime=self.now + timedelta(days=1),
            completed=False,
        )
        AgendaItem.objects.create(
            title="Tamamlanan bugünkü ajanda",
            start_datetime=self.now,
            completed=True,
        )

        response = self.client.get("/api/v1/dashboard/")

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["today_meetings"], 6)
        self.assertEqual(response.data["pending_tasks"], 1)
        self.assertEqual(response.data["callback_calls"], 1)
        self.assertEqual(response.data["today_agenda_items"], 1)
        self.assertEqual(len(response.data["today_meetings_list"]), 5)
        self.assertEqual(
            [meeting["title"] for meeting in response.data["today_meetings_list"]],
            [f"Toplantı {index}" for index in range(1, 6)],
        )
        self.assertEqual(
            response.data["today_meetings_list"][0]["meeting_date"],
            self.today,
        )
        self.assertIn("start_time", response.data["today_meetings_list"][0])
