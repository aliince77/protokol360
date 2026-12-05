from django.test import TestCase
from django.contrib.auth import get_user_model
from rest_framework import status
from rest_framework.test import APITestCase

from apps.accounts.rbac import (
    INSTITUTION_ADMIN,
    PRIVATE_SECRETARY,
    SYSTEM_ADMIN,
    VIEWER,
    assign_application_role,
)
from apps.institutions.models import Institution


User = get_user_model()


class AccountApiTests(APITestCase):
    def setUp(self):
        self.institution = Institution.objects.create(name="Kurum A")
        self.other_institution = Institution.objects.create(name="Kurum B")
        self.admin = User.objects.create_user(
            username="institution-admin",
            password="Str0ng-password!",
            institution=self.institution,
        )
        assign_application_role(self.admin, INSTITUTION_ADMIN)
        self.client.force_authenticate(user=self.admin)

    def test_me_includes_application_role_and_institution(self):
        response = self.client.get("/api/v1/accounts/me/")

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["role"], INSTITUTION_ADMIN)
        self.assertEqual(response.data["institution"], "Kurum A")
        self.assertEqual(response.data["institution_id"], self.institution.pk)
        self.assertEqual(response.data["institution_name"], "Kurum A")
        self.assertIn(INSTITUTION_ADMIN, response.data["groups"])

    def test_manager_lists_only_users_in_their_institution(self):
        same_institution_user = User.objects.create_user(
            username="same-institution",
            institution=self.institution,
        )
        other_institution_user = User.objects.create_user(
            username="other-institution",
            institution=self.other_institution,
        )
        assign_application_role(same_institution_user, VIEWER)
        assign_application_role(other_institution_user, VIEWER)

        response = self.client.get("/api/v1/accounts/users/")

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        usernames = {item["username"] for item in response.data["results"]}
        self.assertEqual(usernames, {"institution-admin", "same-institution"})

    def test_manager_creates_user_in_own_institution(self):
        response = self.client.post(
            "/api/v1/accounts/users/",
            {
                "username": "new-secretary",
                "password": "Str0ng-password!",
                "role_assignment": PRIVATE_SECRETARY,
            },
            format="json",
        )

        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        user = User.objects.get(username="new-secretary")
        self.assertEqual(user.institution_id, self.institution.pk)
        self.assertEqual(response.data["role"], PRIVATE_SECRETARY)
        self.assertTrue(user.check_password("Str0ng-password!"))

    def test_manager_cannot_assign_system_admin_or_move_user(self):
        create_response = self.client.post(
            "/api/v1/accounts/users/",
            {
                "username": "attempt-admin",
                "password": "Str0ng-password!",
                "role_assignment": SYSTEM_ADMIN,
            },
            format="json",
        )
        self.assertEqual(create_response.status_code, status.HTTP_400_BAD_REQUEST)

        target = User.objects.create_user(
            username="movable-user",
            institution=self.institution,
        )
        assign_application_role(target, VIEWER)
        update_response = self.client.patch(
            f"/api/v1/accounts/users/{target.pk}/",
            {"institution": self.other_institution.pk},
            format="json",
        )
        self.assertEqual(update_response.status_code, status.HTTP_400_BAD_REQUEST)
        target.refresh_from_db()
        self.assertEqual(target.institution_id, self.institution.pk)

    def test_viewer_cannot_access_user_management(self):
        viewer = User.objects.create_user(
            username="account-viewer",
            institution=self.institution,
        )
        assign_application_role(viewer, VIEWER)
        self.client.force_authenticate(user=viewer)

        response = self.client.get("/api/v1/accounts/users/")

        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_manager_cannot_change_or_deactivate_their_own_account(self):
        role_response = self.client.patch(
            f"/api/v1/accounts/users/{self.admin.pk}/",
            {"role_assignment": VIEWER},
            format="json",
        )
        deactivate_response = self.client.delete(
            f"/api/v1/accounts/users/{self.admin.pk}/"
        )

        self.assertEqual(role_response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(
            deactivate_response.status_code,
            status.HTTP_400_BAD_REQUEST,
        )
        self.admin.refresh_from_db()
        self.assertTrue(self.admin.is_active)

    def test_system_admin_cannot_change_their_own_role(self):
        system_admin = User.objects.create_superuser(
            username="self-system-admin",
            password="Str0ng-password!",
        )
        self.client.force_authenticate(user=system_admin)

        response = self.client.patch(
            f"/api/v1/accounts/users/{system_admin.pk}/",
            {"role_assignment": VIEWER},
            format="json",
        )

        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_delete_deactivates_user_instead_of_removing_record(self):
        target = User.objects.create_user(
            username="deactivate-me",
            institution=self.institution,
        )
        assign_application_role(target, VIEWER)

        response = self.client.delete(f"/api/v1/accounts/users/{target.pk}/")

        self.assertEqual(response.status_code, status.HTTP_204_NO_CONTENT)
        target.refresh_from_db()
        self.assertFalse(target.is_active)
