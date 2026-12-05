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
from apps.agendas.models import AgendaItem
from apps.institutions.models import Institution


User = get_user_model()


class AgendaApiRoutingTests(SimpleTestCase):
    def test_agendas_collection_resolves_to_list_endpoint(self):
        match = resolve("/api/v1/agendas/")
        self.assertEqual(match.url_name, "agenda-list")


class AgendaApiTests(APITestCase):
    def setUp(self):
        self.institution = Institution.objects.create(name="Kurum A")
        self.other_institution = Institution.objects.create(name="Kurum B")

        self.secretary = User.objects.create_user(
            username="agenda-secretary",
            password="Str0ng-password!",
            institution=self.institution,
        )
        assign_application_role(self.secretary, PRIVATE_SECRETARY)

        self.viewer = User.objects.create_user(
            username="agenda-viewer",
            password="Str0ng-password!",
            institution=self.institution,
        )
        assign_application_role(self.viewer, VIEWER)

        self.outsider = User.objects.create_user(
            username="agenda-outsider",
            password="Str0ng-password!",
            institution=self.other_institution,
        )
        assign_application_role(self.outsider, INSTITUTION_ADMIN)

        self.client.force_authenticate(user=self.secretary)
        self.now = timezone.now()

    def test_list_is_scoped_to_users_institution(self):
        own_item = AgendaItem.objects.create(
            title="Kurum ajanda kaydı",
            owner_institution=self.institution,
            start_datetime=self.now,
        )
        AgendaItem.objects.create(
            title="Diğer kurum ajandası",
            owner_institution=self.other_institution,
            start_datetime=self.now,
        )

        response = self.client.get("/api/v1/agendas/")
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(
            [item["id"] for item in response.data["results"]], [own_item.id]
        )

    def test_secretary_can_create_toggle_and_delete_agenda_item(self):
        create_res = self.client.post(
            "/api/v1/agendas/",
            {
                "title": "Makam brifingi",
                "description": "Sunum hazırlığı",
                "start_datetime": self.now.isoformat(),
                "end_datetime": (self.now + timedelta(hours=1)).isoformat(),
                "priority": "high",
            },
            format="json",
        )
        self.assertEqual(create_res.status_code, status.HTTP_201_CREATED)
        item_id = create_res.data["id"]
        self.assertEqual(
            create_res.data["owner_institution"], self.institution.pk
        )

        toggle_res = self.client.post(f"/api/v1/agendas/{item_id}/toggle/")
        self.assertEqual(toggle_res.status_code, status.HTTP_200_OK)
        self.assertTrue(toggle_res.data["completed"])

        delete_res = self.client.delete(f"/api/v1/agendas/{item_id}/")
        self.assertEqual(delete_res.status_code, status.HTTP_204_NO_CONTENT)

    def test_viewer_cannot_modify_agenda_items(self):
        self.client.force_authenticate(user=self.viewer)
        res = self.client.post(
            "/api/v1/agendas/",
            {
                "title": "İzinsiz kayıt",
                "start_datetime": self.now.isoformat(),
            },
            format="json",
        )
        self.assertEqual(res.status_code, status.HTTP_403_FORBIDDEN)
