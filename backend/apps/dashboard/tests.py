from datetime import timedelta

from django.contrib.auth import get_user_model
from django.utils import timezone
from rest_framework import status
from rest_framework.test import APITestCase

from apps.accounts.rbac import INSTITUTION_ADMIN, assign_application_role
from apps.agendas.models import AgendaItem
from apps.calls.models import CallLog
from apps.contacts.models import Contact
from apps.institutions.models import Institution
from apps.meetings.models import Meeting
from apps.official_notes.models import OfficialNote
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
        self.user.institution = self.institution
        self.user.save(update_fields=["institution"])
        assign_application_role(self.user, INSTITUTION_ADMIN)

    def test_dashboard_returns_metrics_and_todays_meeting_list(self):
        for index in range(6):
            start_time = self.now + timedelta(minutes=index)
            Meeting.objects.create(
                title=f"Toplantı {index + 1}",
                institution=self.institution,
                meeting_date=self.today,
                start_time=start_time,
                end_time=start_time + timedelta(minutes=30),
                status="completed" if index == 0 else "planned",
            )

        future_time = self.now + timedelta(days=1)
        Meeting.objects.create(
            title="İptal edilen bugünkü toplantı",
            institution=self.institution,
            meeting_date=self.today,
            start_time=self.now,
            end_time=self.now + timedelta(minutes=30),
            status="cancelled",
        )
        Meeting.objects.create(
            title="Yarının toplantısı",
            institution=self.institution,
            meeting_date=self.today + timedelta(days=1),
            start_time=future_time,
            end_time=future_time + timedelta(minutes=30),
        )
        other_institution = Institution.objects.create(name="Other Institution")
        outsider_time = self.now + timedelta(hours=4)
        Meeting.objects.create(
            title="Başka kurum toplantısı",
            institution=other_institution,
            meeting_date=self.today,
            start_time=outsider_time,
            end_time=outsider_time + timedelta(minutes=30),
        )
        contact = Contact.objects.create(
            first_name="Test", owner_institution=self.institution
        )
        CallLog.objects.create(
            contact=contact,
            created_by=self.user,
            call_type="incoming",
            status="callback",
        )
        outsider_contact = Contact.objects.create(
            first_name="Başka kurum",
            owner_institution=other_institution,
        )
        CallLog.objects.create(
            contact=outsider_contact,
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
        Task.objects.create(
            title="Devam eden görev",
            created_by=self.user,
            institution=self.institution,
            status="in_progress",
        )
        Task.objects.create(
            title="Tamamlanan görev",
            created_by=self.user,
            institution=self.institution,
            status="completed",
        )
        Task.objects.create(
            title="Diğer kurum görevi",
            created_by=self.user,
            institution=other_institution,
            status="pending",
        )
        AgendaItem.objects.create(
            title="Bugünkü ajanda",
            owner_institution=self.institution,
            start_datetime=self.now,
            completed=False,
        )
        AgendaItem.objects.create(
            title="Yarının ajandası",
            owner_institution=self.institution,
            start_datetime=self.now + timedelta(days=1),
            completed=False,
        )
        AgendaItem.objects.create(
            title="Tamamlanan bugünkü ajanda",
            owner_institution=self.institution,
            start_datetime=self.now,
            completed=True,
        )
        AgendaItem.objects.create(
            title="Diğer kurum ajandası",
            owner_institution=other_institution,
            start_datetime=self.now,
            completed=False,
        )

        response = self.client.get("/api/v1/dashboard/")

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["today_meetings"], 5)
        self.assertEqual(response.data["completed_meetings_count"], 1)
        self.assertEqual(response.data["pending_tasks"], 2)
        self.assertEqual(len(response.data["pending_tasks_list"]), 2)
        self.assertEqual(response.data["callback_calls"], 1)
        self.assertEqual(response.data["today_agenda_items"], 5)
        self.assertEqual(len(response.data["today_meetings_list"]), 5)
        self.assertEqual(
            [meeting["title"] for meeting in response.data["today_meetings_list"]],
            [f"Toplantı {index}" for index in range(2, 7)],
        )
        self.assertEqual(
            response.data["today_meetings_list"][0]["meeting_date"],
            self.today,
        )
        self.assertIn("start_time", response.data["today_meetings_list"][0])
        self.assertIn("next_upcoming", response.data)
        self.assertIn("today_reminders", response.data)

    def test_dashboard_calendar_returns_meetings_agendas_and_tasks_with_due_date(self):
        Meeting.objects.create(
            title="Takvim toplantısı",
            institution=self.institution,
            meeting_date=self.today,
            start_time=self.now,
            end_time=self.now + timedelta(minutes=30),
        )
        Meeting.objects.create(
            title="Sona ermiş toplantı",
            institution=self.institution,
            meeting_date=self.today,
            start_time=self.now - timedelta(hours=2),
            end_time=self.now - timedelta(hours=1),
        )
        OfficialNote.objects.create(
            title="Takvim makam notu",
            content="Hatırlatma içeriği",
            institution=self.institution,
            created_by=self.user,
            remind_at=self.now,
        )
        OfficialNote.objects.create(
            title="Çözülmüş makam notu",
            content="Arşiv",
            institution=self.institution,
            created_by=self.user,
            remind_at=self.now,
            is_resolved=True,
        )
        Task.objects.create(
            title="Vadeli görev",
            created_by=self.user,
            institution=self.institution,
            due_date=self.today,
            status="pending",
        )
        Task.objects.create(
            title="Tamamlanmış görev",
            created_by=self.user,
            institution=self.institution,
            due_date=self.today,
            status="completed",
        )

        res = self.client.get(
            f"/api/v1/dashboard/calendar/?start_date={self.today.isoformat()}&end_date={self.today.isoformat()}"
        )
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        types = {item["type"] for item in res.data}
        self.assertEqual(types, {"meeting", "official_note", "task"})
        titles = {item["title"] for item in res.data}
        self.assertEqual(
            titles,
            {"Takvim toplantısı", "Takvim makam notu", "Vadeli görev"},
        )
