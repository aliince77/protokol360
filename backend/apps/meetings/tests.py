from datetime import timedelta

from django.contrib.auth import get_user_model
from django.test import SimpleTestCase
from django.urls import resolve
from django.utils import timezone
from rest_framework import status
from rest_framework.test import APITestCase

from apps.accounts.rbac import (
    INSTITUTION_ADMIN,
    PRIVATE_SECRETARY,
    VIEWER,
    assign_application_role,
)
from apps.contacts.models import Contact
from apps.institutions.models import Institution
from apps.meetings.models import Meeting, MeetingParticipant


User = get_user_model()


class MeetingApiRoutingTests(SimpleTestCase):
    def test_meetings_collection_resolves_to_list_endpoint(self):
        match = resolve("/api/v1/meetings/")

        self.assertEqual(match.url_name, "meeting-list")


class MeetingApiTests(APITestCase):
    def setUp(self):
        self.institution = Institution.objects.create(name="Kurum A")
        self.other_institution = Institution.objects.create(name="Kurum B")
        self.user = User.objects.create_user(
            username="meeting-manager",
            password="Str0ng-password!",
            institution=self.institution,
        )
        assign_application_role(self.user, INSTITUTION_ADMIN)
        self.client.force_authenticate(user=self.user)
        self.contact = Contact.objects.create(
            first_name="Ada",
            last_name="YILMAZ",
            owner_institution=self.institution,
        )
        self.other_contact = Contact.objects.create(
            first_name="Ece",
            owner_institution=self.other_institution,
        )
        self.start_time = timezone.now() + timedelta(days=1)
        self.end_time = self.start_time + timedelta(hours=1)

    def create_meeting(self, **overrides):
        values = {
            "title": "Planlama toplantısı",
            "institution": self.institution,
            "meeting_date": timezone.localdate() + timedelta(days=1),
            "start_time": self.start_time,
            "end_time": self.end_time,
        }
        values.update(overrides)
        return Meeting.objects.create(**values)

    def meeting_payload(self, **overrides):
        payload = {
            "title": "Yeni toplantı",
            "meeting_date": (timezone.localdate() + timedelta(days=1)).isoformat(),
            "start_time": self.start_time.isoformat(),
            "end_time": self.end_time.isoformat(),
            "participants": [self.contact.pk],
        }
        payload.update(overrides)
        return payload

    def test_list_is_scoped_to_the_users_institution(self):
        own_meeting = self.create_meeting()
        self.create_meeting(
            title="Diğer kurum toplantısı",
            institution=self.other_institution,
        )
        self.create_meeting(title="Kurumsuz toplantı", institution=None)

        response = self.client.get("/api/v1/meetings/")

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(
            [item["id"] for item in response.data["results"]], [own_meeting.pk]
        )

    def test_search_filters_meetings_within_the_institution(self):
        matching = self.create_meeting(title="Quarterly review")
        self.create_meeting(title="Budget planning")
        self.create_meeting(
            title="Other institution quarterly review",
            institution=self.other_institution,
        )

        response = self.client.get(
            "/api/v1/meetings/",
            {"search": "Quarterly"},
        )

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(
            [item["id"] for item in response.data["results"]], [matching.pk]
        )

    def test_manager_can_create_and_update_meeting_participants(self):
        create_response = self.client.post(
            "/api/v1/meetings/",
            self.meeting_payload(),
            format="json",
        )

        self.assertEqual(create_response.status_code, status.HTTP_201_CREATED)
        meeting = Meeting.objects.get(pk=create_response.data["id"])
        self.assertEqual(meeting.institution_id, self.institution.pk)
        self.assertEqual(meeting.created_by_id, self.user.pk)
        self.assertEqual(
            create_response.data["participant_contacts"][0]["id"],
            self.contact.pk,
        )

        update_response = self.client.patch(
            f"/api/v1/meetings/{meeting.pk}/",
            {"title": "Güncellenen toplantı", "participants": []},
            format="json",
        )

        self.assertEqual(update_response.status_code, status.HTTP_200_OK)
        self.assertEqual(update_response.data["title"], "Güncellenen Toplantı")
        self.assertEqual(update_response.data["participant_contacts"], [])
        self.assertFalse(
            MeetingParticipant.objects.filter(meeting=meeting).exists()
        )

    def test_manager_cannot_assign_meeting_or_participant_to_other_tenant(self):
        institution_response = self.client.post(
            "/api/v1/meetings/",
            self.meeting_payload(institution=self.other_institution.pk),
            format="json",
        )
        participant_response = self.client.post(
            "/api/v1/meetings/",
            self.meeting_payload(participants=[self.other_contact.pk]),
            format="json",
        )

        self.assertEqual(
            institution_response.status_code,
            status.HTTP_400_BAD_REQUEST,
        )
        self.assertEqual(
            participant_response.status_code,
            status.HTTP_400_BAD_REQUEST,
        )

    def test_duplicate_participants_are_rejected(self):
        response = self.client.post(
            "/api/v1/meetings/",
            self.meeting_payload(
                participants=[self.contact.pk, self.contact.pk]
            ),
            format="json",
        )

        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("participants", response.data)

    def test_meeting_time_range_must_be_valid(self):
        response = self.client.post(
            "/api/v1/meetings/",
            self.meeting_payload(end_time=self.start_time.isoformat()),
            format="json",
        )

        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("end_time", response.data)

    def test_cancel_keeps_meeting_record_and_completed_meetings_cannot_be_cancelled(self):
        meeting = self.create_meeting()

        response = self.client.post(
            f"/api/v1/meetings/{meeting.pk}/cancel/"
        )

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["status"], "cancelled")
        self.assertTrue(Meeting.objects.filter(pk=meeting.pk).exists())
        update_cancelled_response = self.client.patch(
            f"/api/v1/meetings/{meeting.pk}/",
            {"title": "Canceled title"},
            format="json",
        )
        self.assertEqual(
            update_cancelled_response.status_code,
            status.HTTP_400_BAD_REQUEST,
        )

        completed_meeting = self.create_meeting(
            title="Tamamlanan toplantı",
            status="completed",
        )
        completed_response = self.client.post(
            f"/api/v1/meetings/{completed_meeting.pk}/cancel/"
        )
        self.assertEqual(
            completed_response.status_code,
            status.HTTP_400_BAD_REQUEST,
        )

    def test_read_only_role_can_list_but_cannot_create_meetings(self):
        viewer = User.objects.create_user(
            username="meeting-viewer",
            institution=self.institution,
        )
        assign_application_role(viewer, VIEWER)
        self.client.force_authenticate(user=viewer)

        list_response = self.client.get("/api/v1/meetings/")
        create_response = self.client.post(
            "/api/v1/meetings/",
            self.meeting_payload(),
            format="json",
        )

        self.assertEqual(list_response.status_code, status.HTTP_200_OK)
        self.assertEqual(create_response.status_code, status.HTTP_403_FORBIDDEN)

    def test_institution_admin_does_not_receive_legacy_unassigned_participants(self):
        legacy_contact = Contact.objects.create(first_name="Eski kayıt")
        meeting = self.create_meeting()
        MeetingParticipant.objects.create(meeting=meeting, contact=legacy_contact)

        response = self.client.get(f"/api/v1/meetings/{meeting.pk}/")

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["participant_contacts"], [])

        update_response = self.client.patch(
            f"/api/v1/meetings/{meeting.pk}/",
            {"title": "Güncel başlık"},
            format="json",
        )
        self.assertEqual(update_response.status_code, status.HTTP_200_OK)
        self.assertTrue(
            MeetingParticipant.objects.filter(
                meeting=meeting,
                contact=legacy_contact,
            ).exists()
        )

    def test_private_secretary_can_create_meeting(self):
        assign_application_role(self.user, PRIVATE_SECRETARY)

        response = self.client.post(
            "/api/v1/meetings/",
            self.meeting_payload(),
            format="json",
        )

        self.assertEqual(response.status_code, status.HTTP_201_CREATED)

    def test_system_admin_can_create_meeting_for_another_institution(self):
        system_admin = User.objects.create_superuser(
            username="meeting-system-admin",
            password="Str0ng-password!",
        )
        self.client.force_authenticate(user=system_admin)

        response = self.client.post(
            "/api/v1/meetings/",
            self.meeting_payload(
                institution=self.other_institution.pk,
                participants=[self.other_contact.pk],
            ),
            format="json",
        )

        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        meeting = Meeting.objects.get(pk=response.data["id"])
        self.assertEqual(meeting.institution_id, self.other_institution.pk)
        self.assertEqual(
            response.data["participant_contacts"][0]["id"],
            self.other_contact.pk,
        )

    def test_can_create_and_filter_event_entry_type(self):
        event_res = self.client.post(
            "/api/v1/meetings/",
            self.meeting_payload(
                title="Gaziler Günü Yemeği",
                entry_type="event",
                participants=[],
            ),
            format="json",
        )
        self.assertEqual(event_res.status_code, status.HTTP_201_CREATED)
        self.assertEqual(event_res.data["entry_type"], "event")

        self.create_meeting(title="İl Genel Toplantısı", entry_type="meeting")

        filtered = self.client.get("/api/v1/meetings/?entry_type=event")
        self.assertEqual(filtered.status_code, status.HTTP_200_OK)
        self.assertEqual(
            [item["title"] for item in filtered.data["results"]],
            ["Gaziler Günü Yemeği"],
        )
