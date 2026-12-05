from django.contrib.auth import get_user_model
from django.test import SimpleTestCase
from django.urls import resolve
from rest_framework import status
from rest_framework.test import APITestCase

from apps.accounts.rbac import (
    INSTITUTION_ADMIN,
    SYSTEM_ADMIN,
    assign_application_role,
)
from apps.institutions.models import Institution


User = get_user_model()


class InstitutionApiRoutingTests(SimpleTestCase):
    def test_institutions_collection_resolves_to_list_endpoint(self):
        match = resolve("/api/v1/institutions/")
        self.assertEqual(match.url_name, "institution-list")


class InstitutionApiTests(APITestCase):
    def setUp(self):
        self.institution_a = Institution.objects.create(name="Kurum A")
        self.institution_b = Institution.objects.create(name="Kurum B")

        self.system_admin = User.objects.create_user(
            username="inst-sysadmin",
            password="Str0ng-password!",
            institution=self.institution_a,
        )
        assign_application_role(self.system_admin, SYSTEM_ADMIN)

        self.institution_admin = User.objects.create_user(
            username="inst-admin",
            password="Str0ng-password!",
            institution=self.institution_a,
        )
        assign_application_role(self.institution_admin, INSTITUTION_ADMIN)

    def test_system_admin_can_list_create_update_and_deactivate_institution(self):
        self.client.force_authenticate(user=self.system_admin)

        list_res = self.client.get("/api/v1/institutions/")
        self.assertEqual(list_res.status_code, status.HTTP_200_OK)
        self.assertEqual(list_res.data["count"], 2)
        self.assertEqual(len(list_res.data["results"]), 2)

        create_res = self.client.post(
            "/api/v1/institutions/",
            {
                "name": "Kurum C",
                "short_name": "KC",
                "phone": "05423552545",
            },
            format="json",
        )
        self.assertEqual(create_res.status_code, status.HTTP_201_CREATED)
        self.assertEqual(create_res.data["phone"], "0 (542) 355 25 45")
        inst_id = create_res.data["id"]

        delete_res = self.client.delete(f"/api/v1/institutions/{inst_id}/")
        self.assertEqual(delete_res.status_code, status.HTTP_204_NO_CONTENT)
        self.assertFalse(Institution.objects.get(pk=inst_id).is_active)

    def test_non_system_admin_only_sees_own_institution_and_cannot_modify(self):
        self.client.force_authenticate(user=self.institution_admin)

        list_res = self.client.get("/api/v1/institutions/")
        self.assertEqual(list_res.status_code, status.HTTP_200_OK)
        self.assertEqual(
            [item["id"] for item in list_res.data["results"]], [self.institution_a.id]
        )

        create_res = self.client.post(
            "/api/v1/institutions/",
            {"name": "Yetkisiz Kurum"},
            format="json",
        )
        self.assertEqual(create_res.status_code, status.HTTP_403_FORBIDDEN)
