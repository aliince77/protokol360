import re
from django.core import mail
from django.test import TestCase
from unittest.mock import patch

from django.contrib.auth import get_user_model
from rest_framework import status
from rest_framework.test import APITestCase

from apps.accounts.rbac import (
    INSTITUTION_ADMIN,
    PERSONNEL,
    PRIVATE_SECRETARY,
    SYSTEM_ADMIN,
    VIEWER,
    assign_application_role,
)
from apps.accounts.two_factor import get_totp_code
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

    def test_system_admin_only_creates_institution_admin_with_email_and_temp_password(
        self,
    ):
        system_admin = User.objects.create_superuser(
            username="sysadmin-creator",
            password="Str0ng-password!",
        )
        self.client.force_authenticate(user=system_admin)

        forbidden_res = self.client.post(
            "/api/v1/accounts/users/",
            {
                "email": "personel@kurum.gov.tr",
                "password": "TempPass123!",
                "role_assignment": PERSONNEL,
                "institution": self.institution.pk,
            },
            format="json",
        )
        self.assertEqual(forbidden_res.status_code, status.HTTP_400_BAD_REQUEST)

        create_res = self.client.post(
            "/api/v1/accounts/users/",
            {
                "email": "Yonetici@Kurum.gov.tr",
                "first_name": "ahmet",
                "last_name": "yılmaz",
                "password": "TempPass123!",
                "role_assignment": INSTITUTION_ADMIN,
                "institution": self.institution.pk,
            },
            format="json",
        )
        self.assertEqual(create_res.status_code, status.HTTP_201_CREATED)
        self.assertEqual(create_res.data["username"], "yonetici@kurum.gov.tr")
        self.assertEqual(create_res.data["first_name"], "Ahmet")
        self.assertEqual(create_res.data["last_name"], "YILMAZ")
        self.assertTrue(create_res.data["must_change_password"])
        self.assertEqual(len(mail.outbox), 1)
        self.assertIn("yonetici@kurum.gov.tr", mail.outbox[0].to)

        created_user = User.objects.get(pk=create_res.data["id"])
        self.client.force_authenticate(user=created_user)
        change_res = self.client.post(
            "/api/v1/accounts/change-password/",
            {
                "current_password": "TempPass123!",
                "new_password": "NewStrongPass99!",
            },
            format="json",
        )
        self.assertEqual(change_res.status_code, status.HTTP_200_OK)
        created_user.refresh_from_db()
        self.assertFalse(created_user.must_change_password)
        self.assertTrue(created_user.check_password("NewStrongPass99!"))

    def test_email_otp_login_and_optional_totp_setup(self):
        standard_user = User.objects.create_user(
            username="plain.user@kurum.gov.tr",
            email="plain.user@kurum.gov.tr",
            password="Str0ng-password!",
            institution=self.institution,
        )
        assign_application_role(standard_user, VIEWER)
        self.client.force_authenticate(user=None)
        plain_login = self.client.post(
            "/api/token/",
            {"username": "plain.user@kurum.gov.tr", "password": "Str0ng-password!"},
            format="json",
        )
        self.assertEqual(plain_login.status_code, status.HTTP_200_OK)
        self.assertIn("access", plain_login.data)
        self.assertNotIn("requires_2fa", plain_login.data)

        user = User.objects.create_user(
            username="otp.user@kurum.gov.tr",
            email="otp.user@kurum.gov.tr",
            password="Str0ng-password!",
            institution=self.institution,
            email_otp_enabled=True,
        )
        assign_application_role(user, VIEWER)
        self.client.force_authenticate(user=None)
        mail.outbox.clear()

        login_res = self.client.post(
            "/api/token/",
            {"username": "otp.user@kurum.gov.tr", "password": "Str0ng-password!"},
            format="json",
            HTTP_AUTHORIZATION="Bearer stale-invalid-token",
        )
        self.assertEqual(login_res.status_code, status.HTTP_200_OK)
        self.assertTrue(login_res.data["requires_2fa"])
        self.assertEqual(login_res.data["method"], "email")
        self.assertEqual(len(mail.outbox), 1)
        otp_match = re.search(r"\b(\d{6})\b", mail.outbox[0].body)
        self.assertIsNotNone(otp_match)
        otp_code = otp_match.group(1)

        bad_verify = self.client.post(
            "/api/v1/accounts/2fa/verify/",
            {
                "challenge_token": login_res.data["challenge_token"],
                "code": "000000",
                "method": "email",
            },
            format="json",
        )
        self.assertEqual(bad_verify.status_code, status.HTTP_400_BAD_REQUEST)

        verify_res = self.client.post(
            "/api/v1/accounts/2fa/verify/",
            {
                "challenge_token": login_res.data["challenge_token"],
                "code": otp_code,
                "method": "email",
            },
            format="json",
        )
        self.assertEqual(verify_res.status_code, status.HTTP_200_OK)
        self.assertIn("access", verify_res.data)
        self.assertIn("refresh", verify_res.data)

        # Enable optional TOTP in settings
        self.client.force_authenticate(user=user)
        setup_res = self.client.post("/api/v1/accounts/2fa/totp/setup/", format="json")
        self.assertEqual(setup_res.status_code, status.HTTP_200_OK)
        secret = setup_res.data["secret"]
        self.assertIn("otpauth://totp/", setup_res.data["otpauth_url"])

        enable_res = self.client.post(
            "/api/v1/accounts/2fa/totp/enable/",
            {"code": get_totp_code(secret)},
            format="json",
        )
        self.assertEqual(enable_res.status_code, status.HTTP_200_OK)
        self.assertTrue(enable_res.data["totp_enabled"])

        # Login now defaults to TOTP with email fallback available
        self.client.force_authenticate(user=None)
        totp_login = self.client.post(
            "/api/token/",
            {"username": "otp.user@kurum.gov.tr", "password": "Str0ng-password!"},
            format="json",
        )
        self.assertEqual(totp_login.status_code, status.HTTP_200_OK)
        self.assertEqual(totp_login.data["method"], "totp")
        self.assertIn("email", totp_login.data["available_methods"])

        totp_verify = self.client.post(
            "/api/v1/accounts/2fa/verify/",
            {
                "challenge_token": totp_login.data["challenge_token"],
                "code": get_totp_code(secret),
                "method": "totp",
            },
            format="json",
        )
        self.assertEqual(totp_verify.status_code, status.HTTP_200_OK)
        self.assertIn("access", totp_verify.data)

        # Disable TOTP
        self.client.force_authenticate(user=user)
        disable_res = self.client.post(
            "/api/v1/accounts/2fa/totp/disable/",
            {"password": "Str0ng-password!"},
            format="json",
        )
        self.assertEqual(disable_res.status_code, status.HTTP_200_OK)
        self.assertFalse(disable_res.data["totp_enabled"])

    def test_user_can_update_own_profile_fields(self):
        self.client.force_authenticate(user=self.admin)
        res = self.client.patch(
            "/api/v1/accounts/me/",
            {
                "first_name": "ayşe",
                "last_name": "kaya",
                "title": "şube müdürü",
                "department": "yazı işleri müdürlüğü",
                "office_location": "Kat 2, Oda 204",
                "phone": "0252 214 00 00",
                "extension_number": "1204",
                "mobile_phone": "0555 111 22 33",
                "address": "Menteşe / Muğla",
                "bio": "Protokol ve koordinasyon sorumlusu",
                "emergency_contact_name": "mehmet kaya",
                "emergency_contact_phone": "0555 444 55 66",
            },
            format="json",
        )
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertEqual(res.data["first_name"], "Ayşe")
        self.assertEqual(res.data["last_name"], "KAYA")
        self.assertEqual(res.data["title"], "Şube Müdürü")
        self.assertEqual(res.data["department"], "Yazı İşleri Müdürlüğü")
        self.assertEqual(res.data["office_location"], "Kat 2, Oda 204")
        self.assertEqual(res.data["address"], "Menteşe / Muğla")
        self.assertEqual(res.data["emergency_contact_name"], "Mehmet Kaya")

    def test_resend_invite_generates_new_temp_password_and_emails_user(self):
        target = User.objects.create_user(
            username="davet@kurum.gov.tr",
            email="davet@kurum.gov.tr",
            password="OldPassword123!",
            institution=self.institution,
            must_change_password=False,
        )
        assign_application_role(target, VIEWER)

        self.client.force_authenticate(user=self.admin)
        mail.outbox.clear()

        res = self.client.post(f"/api/v1/accounts/users/{target.pk}/resend-invite/")
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        target.refresh_from_db()
        self.assertTrue(target.must_change_password)
        self.assertFalse(target.check_password("OldPassword123!"))
        self.assertEqual(len(mail.outbox), 1)
        self.assertIn("davet@kurum.gov.tr", mail.outbox[0].to)

    @patch(
        "apps.accounts.api.serializers.send_mail",
        side_effect=RuntimeError("SMTP down"),
    )
    def test_create_user_returns_email_warnings_when_smtp_fails(self, _mock_mail):
        self.client.force_authenticate(user=self.admin)
        res = self.client.post(
            "/api/v1/accounts/users/",
            {
                "email": "mailhata@kurum.gov.tr",
                "first_name": "Mehmet",
                "last_name": "Kaya",
                "password": "TempPass123!",
                "role_assignment": VIEWER,
            },
            format="json",
        )
        self.assertEqual(res.status_code, status.HTTP_201_CREATED)
        self.assertIn("email_warnings", res.data)
        self.assertTrue(len(res.data["email_warnings"]) >= 1)

    def test_password_reset_flow_via_email_otp(self):
        target = User.objects.create_user(
            username="reset.user@kurum.gov.tr",
            email="reset.user@kurum.gov.tr",
            password="OldPassword123!",
            institution=self.institution,
            must_change_password=True,
        )
        assign_application_role(target, VIEWER)
        self.client.force_authenticate(user=None)
        mail.outbox.clear()

        unknown_res = self.client.post(
            "/api/v1/accounts/password-reset/request/",
            {"email": "nonexistent@kurum.gov.tr"},
            format="json",
        )
        self.assertEqual(unknown_res.status_code, status.HTTP_200_OK)
        self.assertEqual(len(mail.outbox), 0)

        req_res = self.client.post(
            "/api/v1/accounts/password-reset/request/",
            {"email": "RESET.USER@kurum.gov.tr"},
            format="json",
        )
        self.assertEqual(req_res.status_code, status.HTTP_200_OK)
        self.assertEqual(len(mail.outbox), 1)
        otp_match = re.search(r"\b(\d{6})\b", mail.outbox[0].body)
        self.assertIsNotNone(otp_match)
        code = otp_match.group(1)

        bad_confirm = self.client.post(
            "/api/v1/accounts/password-reset/confirm/",
            {
                "email": "reset.user@kurum.gov.tr",
                "code": "000000",
                "new_password": "NewStrongPassword123!",
            },
            format="json",
        )
        self.assertEqual(bad_confirm.status_code, status.HTTP_400_BAD_REQUEST)

        confirm_res = self.client.post(
            "/api/v1/accounts/password-reset/confirm/",
            {
                "email": "reset.user@kurum.gov.tr",
                "code": code,
                "new_password": "NewStrongPassword123!",
            },
            format="json",
        )
        self.assertEqual(confirm_res.status_code, status.HTTP_200_OK)
        target.refresh_from_db()
        self.assertTrue(target.check_password("NewStrongPassword123!"))
        self.assertFalse(target.must_change_password)

    def test_first_login_sends_admin_notification_email_once(self):
        sys_admin = User.objects.create_user(
            username="sysadmin@protokol360.com",
            email="sysadmin@protokol360.com",
            password="StrongPassword123!",
        )
        assign_application_role(sys_admin, SYSTEM_ADMIN)
        new_user = User.objects.create_user(
            username="ilkgiris@kurum.gov.tr",
            email="ilkgiris@kurum.gov.tr",
            first_name="Ayşe",
            last_name="Demir",
            password="StrongPassword123!",
            institution=self.institution,
        )
        assign_application_role(new_user, VIEWER)
        self.client.force_authenticate(user=None)
        mail.outbox.clear()

        first_res = self.client.post(
            "/api/token/",
            {"username": "ilkgiris@kurum.gov.tr", "password": "StrongPassword123!"},
            format="json",
        )
        self.assertEqual(first_res.status_code, status.HTTP_200_OK)
        self.assertIn("access", first_res.data)
        self.assertEqual(len(mail.outbox), 1)
        self.assertIn("sysadmin@protokol360.com", mail.outbox[0].to)
        self.assertIn("İlk Giriş Bildirimi:", mail.outbox[0].subject)
        self.assertIn("Ayşe Demir", mail.outbox[0].body)

        mail.outbox.clear()
        second_res = self.client.post(
            "/api/token/",
            {"username": "ilkgiris@kurum.gov.tr", "password": "StrongPassword123!"},
            format="json",
        )
        self.assertEqual(second_res.status_code, status.HTTP_200_OK)
        self.assertEqual(len(mail.outbox), 0)

    def test_first_login_with_email_2fa_notifies_admin_after_verification(self):
        sys_admin = User.objects.create_user(
            username="sysadmin2@protokol360.com",
            email="sysadmin2@protokol360.com",
            password="StrongPassword123!",
        )
        assign_application_role(sys_admin, SYSTEM_ADMIN)
        otp_user = User.objects.create_user(
            username="otpuser@kurum.gov.tr",
            email="otpuser@kurum.gov.tr",
            first_name="Can",
            last_name="Yılmaz",
            password="StrongPassword123!",
            institution=self.institution,
            email_otp_enabled=True,
        )
        assign_application_role(otp_user, VIEWER)
        self.client.force_authenticate(user=None)
        mail.outbox.clear()

        login_res = self.client.post(
            "/api/token/",
            {"username": "otpuser@kurum.gov.tr", "password": "StrongPassword123!"},
            format="json",
        )
        self.assertEqual(login_res.status_code, status.HTTP_200_OK)
        self.assertTrue(login_res.data["requires_2fa"])
        self.assertEqual(len(mail.outbox), 1)
        self.assertEqual(mail.outbox[0].to, ["otpuser@kurum.gov.tr"])

        otp_match = re.search(r"\b(\d{6})\b", mail.outbox[0].body)
        self.assertIsNotNone(otp_match)
        code = otp_match.group(1)

        mail.outbox.clear()
        verify_res = self.client.post(
            "/api/v1/accounts/2fa/verify/",
            {
                "challenge_token": login_res.data["challenge_token"],
                "code": code,
                "method": "email",
            },
            format="json",
        )
        self.assertEqual(verify_res.status_code, status.HTTP_200_OK)
        self.assertIn("access", verify_res.data)
        self.assertEqual(len(mail.outbox), 1)
        self.assertIn("sysadmin2@protokol360.com", mail.outbox[0].to)
        self.assertIn("İlk Giriş Bildirimi:", mail.outbox[0].subject)

    @patch(
        "apps.accounts.api.views.send_first_login_admin_notification",
        side_effect=RuntimeError("SMTP down"),
    )
    def test_first_login_succeeds_even_if_admin_email_fails(self, mock_notify):
        new_user = User.objects.create_user(
            username="mailfail@kurum.gov.tr",
            email="mailfail@kurum.gov.tr",
            password="StrongPassword123!",
            institution=self.institution,
        )
        assign_application_role(new_user, VIEWER)
        self.client.force_authenticate(user=None)

        res = self.client.post(
            "/api/token/",
            {"username": "mailfail@kurum.gov.tr", "password": "StrongPassword123!"},
            format="json",
        )
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertIn("access", res.data)
        mock_notify.assert_called_once()
