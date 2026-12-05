from django.contrib.auth import get_user_model
from django.test import SimpleTestCase
from django.urls import resolve
from rest_framework import status
from rest_framework.test import APITestCase

from apps.accounts.rbac import (
    INSTITUTION_ADMIN,
    PRIVATE_SECRETARY,
    VIEWER,
    assign_application_role,
)
from apps.calls.models import CallLog
from apps.contacts.models import Contact
from apps.institutions.models import Institution


User = get_user_model()


class CallApiRoutingTests(SimpleTestCase):
    def test_calls_collection_resolves_to_list_endpoint(self):
        match = resolve("/api/v1/calls/")
        self.assertEqual(match.url_name, "call-list")


class CallApiTests(APITestCase):
    def setUp(self):
        self.institution = Institution.objects.create(name="Kurum A")
        self.other_institution = Institution.objects.create(name="Kurum B")

        self.secretary = User.objects.create_user(
            username="call-secretary",
            password="Str0ng-password!",
            institution=self.institution,
        )
        assign_application_role(self.secretary, PRIVATE_SECRETARY)

        self.viewer = User.objects.create_user(
            username="call-viewer",
            password="Str0ng-password!",
            institution=self.institution,
        )
        assign_application_role(self.viewer, VIEWER)

        self.outsider = User.objects.create_user(
            username="call-outsider",
            password="Str0ng-password!",
            institution=self.other_institution,
        )
        assign_application_role(self.outsider, INSTITUTION_ADMIN)

        self.contact = Contact.objects.create(
            first_name="Ada",
            last_name="YILMAZ",
            mobile_phone="0 (542) 355 25 45",
            owner_institution=self.institution,
        )
        self.other_contact = Contact.objects.create(
            first_name="Ece",
            owner_institution=self.other_institution,
        )
        self.client.force_authenticate(user=self.secretary)

    def test_list_is_scoped_to_users_institution(self):
        own_call = CallLog.objects.create(
            contact=self.contact,
            created_by=self.secretary,
            call_type="incoming",
            status="callback",
        )
        CallLog.objects.create(
            contact=self.other_contact,
            created_by=self.outsider,
            call_type="incoming",
            status="callback",
        )

        res = self.client.get("/api/v1/calls/")
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertEqual([item["id"] for item in res.data["results"]], [own_call.id])

    def test_secretary_can_create_and_complete_call_log(self):
        create_res = self.client.post(
            "/api/v1/calls/",
            {
                "contact": self.contact.pk,
                "call_type": "incoming",
                "status": "callback",
                "subject": "Randevu talebi",
                "note": "Öğleden sonra geri aranacak",
            },
            format="json",
        )
        self.assertEqual(create_res.status_code, status.HTTP_201_CREATED)
        call_id = create_res.data["id"]
        self.assertEqual(create_res.data["owner_institution"], self.institution.pk)

        complete_res = self.client.post(f"/api/v1/calls/{call_id}/complete/")
        self.assertEqual(complete_res.status_code, status.HTTP_200_OK)
        self.assertEqual(complete_res.data["status"], "completed")

    def test_cannot_create_call_for_other_institution_contact(self):
        res = self.client.post(
            "/api/v1/calls/",
            {
                "contact": self.other_contact.pk,
                "call_type": "outgoing",
            },
            format="json",
        )
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)

    def test_viewer_cannot_create_call_log(self):
        self.client.force_authenticate(user=self.viewer)
        res = self.client.post(
            "/api/v1/calls/",
            {
                "contact": self.contact.pk,
                "call_type": "incoming",
            },
            format="json",
        )
        self.assertEqual(res.status_code, status.HTTP_403_FORBIDDEN)
