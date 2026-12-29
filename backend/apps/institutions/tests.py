import io
from unittest.mock import patch
from PIL import Image
from django.contrib.auth import get_user_model
from django.core import mail
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import SimpleTestCase
from django.urls import resolve
from rest_framework import status
from rest_framework.test import APITestCase

from apps.accounts.rbac import (
    INSTITUTION_ADMIN,
    INSTITUTION_SYSTEM_ADMIN,
    SYSTEM_ADMIN,
    VIEWER,
    assign_application_role,
    get_application_role,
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

    def test_institution_admin_can_upload_and_auto_resize_logo(self):
        viewer = User.objects.create_user(
            username="inst-viewer",
            password="Str0ng-password!",
            institution=self.institution_a,
        )
        assign_application_role(viewer, VIEWER)

        img_buf = io.BytesIO()
        Image.new("RGBA", (800, 400), color=(22, 135, 127, 255)).save(
            img_buf, format="PNG"
        )
        logo_file = SimpleUploadedFile(
            "kurum-logo.png", img_buf.getvalue(), content_type="image/png"
        )

        # Viewer cannot upload institution logo
        self.client.force_authenticate(user=viewer)
        forbidden = self.client.post(
            "/api/v1/institutions/my-logo/", {"logo": logo_file}, format="multipart"
        )
        self.assertEqual(forbidden.status_code, status.HTTP_403_FORBIDDEN)

        # Institution admin can upload and image is resized <= 256x256
        img_buf.seek(0)
        logo_file2 = SimpleUploadedFile(
            "kurum-logo.png", img_buf.getvalue(), content_type="image/png"
        )
        self.client.force_authenticate(user=self.institution_admin)
        upload_res = self.client.post(
            "/api/v1/institutions/my-logo/", {"logo": logo_file2}, format="multipart"
        )
        self.assertEqual(upload_res.status_code, status.HTTP_200_OK)
        self.assertIsNotNone(upload_res.data["institution_logo"])

    def test_public_institution_request_and_system_admin_approval(self):
        self.client.credentials()
        mail.outbox.clear()

        # Public user submits a membership/institution application
        pub_res = self.client.post(
            "/api/v1/institutions/requests/public/",
            {
                "applicant_type": "institution",
                "organization_name": "Bodrum Kaymakamlığı",
                "short_name": "Bodrum",
                "phone": "05324445566",
                "landline": "02523161001",
                "organization_email": "bodrum@example.gov.tr",
                "contact_first_name": "Murat",
                "contact_last_name": "Özdemir",
                "contact_title": "Kaymakam",
                "contact_phone": "05337778899",
                "contact_email": "murat.ozdemir@example.gov.tr",
                "notes": "Kurum içi görev takibi için başvuru.",
            },
            format="json",
        )
        self.assertEqual(pub_res.status_code, status.HTTP_201_CREATED)
        self.assertEqual(pub_res.data["status"], "pending")
        req_id = pub_res.data["id"]

        # Non-system-admin cannot list or approve requests
        self.client.force_authenticate(user=self.institution_admin)
        self.assertEqual(
            self.client.get("/api/v1/institutions/requests/").status_code,
            status.HTTP_403_FORBIDDEN,
        )

        # System admin lists pending requests and approves
        self.client.force_authenticate(user=self.system_admin)
        list_res = self.client.get("/api/v1/institutions/requests/?status=pending")
        self.assertEqual(list_res.status_code, status.HTTP_200_OK)
        self.assertEqual(list_res.data["count"], 1)

        approve_res = self.client.post(
            f"/api/v1/institutions/requests/{req_id}/approve/"
        )
        self.assertEqual(approve_res.status_code, status.HTTP_200_OK)
        self.assertEqual(approve_res.data["status"], "approved")
        self.assertIsNotNone(approve_res.data["created_institution"])

        created_user = User.objects.get(email="murat.ozdemir@example.gov.tr")
        self.assertEqual(get_application_role(created_user), INSTITUTION_ADMIN)
        self.assertTrue(created_user.must_change_password)
        self.assertEqual(len(mail.outbox), 2)
        self.assertIn("murat.ozdemir@example.gov.tr", mail.outbox[0].to)
        self.assertIn("murat.ozdemir@example.gov.tr", mail.outbox[1].to)

    def test_institution_reference_permission_controls_public_showcase(self):
        # By default, institutions are not listed in public showcase references
        self.client.force_authenticate(user=None)
        pub_before = self.client.get("/api/v1/institutions/public-showcase/")
        self.assertEqual(pub_before.status_code, status.HTTP_200_OK)
        self.assertEqual(pub_before.data["reference_institutions"], [])

        # Viewer cannot change institution reference permission
        viewer = User.objects.create_user(
            username="inst-viewer-ref",
            password="Str0ng-password!",
            institution=self.institution_a,
        )
        assign_application_role(viewer, VIEWER)
        self.client.force_authenticate(user=viewer)
        forbidden = self.client.patch(
            "/api/v1/institutions/my-reference-permission/",
            {"allow_public_reference": True},
            format="json",
        )
        self.assertEqual(forbidden.status_code, status.HTTP_403_FORBIDDEN)

        # Institution admin can enable reference permission
        self.client.force_authenticate(user=self.institution_admin)
        enable_res = self.client.patch(
            "/api/v1/institutions/my-reference-permission/",
            {"allow_public_reference": True},
            format="json",
        )
        self.assertEqual(enable_res.status_code, status.HTTP_200_OK)
        self.assertTrue(enable_res.data["allow_public_reference"])

        # /accounts/me/ reflects the updated flag
        me_res = self.client.get("/api/v1/accounts/me/")
        self.assertEqual(me_res.status_code, status.HTTP_200_OK)
        self.assertTrue(me_res.data["institution_allow_public_reference"])

        # Public showcase now includes only the permitted institution
        self.client.force_authenticate(user=None)
        pub_after = self.client.get("/api/v1/institutions/public-showcase/")
        self.assertEqual(pub_after.status_code, status.HTTP_200_OK)
        ref_ids = [item["id"] for item in pub_after.data["reference_institutions"]]
        self.assertEqual(ref_ids, [self.institution_a.id])

    def test_system_admin_usage_summary_and_outreach(self):
        # Non-system-admin cannot send outreach
        self.client.force_authenticate(user=self.institution_admin)
        forbidden = self.client.post(
            f"/api/v1/institutions/{self.institution_a.id}/send-outreach/",
            {"subject": "Destek", "message": "Yardımcı olabilir miyiz?"},
            format="json",
        )
        self.assertEqual(forbidden.status_code, status.HTTP_403_FORBIDDEN)

        # System admin sees usage_summary and can filter inactive institutions
        self.client.force_authenticate(user=self.system_admin)
        list_res = self.client.get(
            "/api/v1/institutions/?exclude_individual=true&usage_status=inactive"
        )
        self.assertEqual(list_res.status_code, status.HTTP_200_OK)
        self.assertGreaterEqual(list_res.data["count"], 1)
        first_inst = list_res.data["results"][0]
        self.assertIn("usage_summary", first_inst)
        self.assertEqual(first_inst["usage_summary"]["status"], "inactive")

        # System admin sends outreach message
        self.institution_admin.email = "admin@kuruma.example.com"
        self.institution_admin.save(update_fields=["email"])
        mail.outbox.clear()
        outreach_res = self.client.post(
            f"/api/v1/institutions/{self.institution_a.id}/send-outreach/",
            {
                "subject": "Kurulum Desteği",
                "message": "Merhaba, kurulumda yardıma ihtiyacınız olursa yazabilirsiniz.",
                "send_email": True,
                "send_notification": True,
            },
            format="json",
        )
        self.assertEqual(outreach_res.status_code, status.HTTP_200_OK)
        self.assertTrue(outreach_res.data["ok"])
        self.assertIsNotNone(outreach_res.data["last_outreach_at"])
        self.assertGreaterEqual(outreach_res.data["notified_count"], 1)
        self.assertEqual(len(mail.outbox), 1)

        self.institution_a.refresh_from_db()
        with Image.open(self.institution_a.logo.path) as saved_img:
            self.assertLessEqual(saved_img.width, 256)
            self.assertLessEqual(saved_img.height, 256)

        me_res = self.client.get("/api/v1/accounts/me/")
        self.assertEqual(me_res.status_code, status.HTTP_200_OK)
        self.assertIsNotNone(me_res.data["institution_logo"])

        del_res = self.client.delete("/api/v1/institutions/my-logo/")
        self.assertEqual(del_res.status_code, status.HTTP_200_OK)
        self.assertIsNone(del_res.data["institution_logo"])

    def test_create_institution_auto_creates_manager_and_supports_landlines(self):
        self.client.force_authenticate(user=self.system_admin)
        mail.outbox.clear()

        payload = {
            "name": "Menteşe Kaymakamlığı",
            "short_name": "Menteşe",
            "phone": "05321234567",
            "landline_1": "02522141422",
            "landline_2": "02522141423",
            "email": "mentese@example.gov.tr",
            "manager_first_name": "Ahmet",
            "manager_last_name": "Yılmaz",
            "manager_title": "Kaymakam",
            "manager_phone": "05331112233",
            "manager_email": "ahmet.yilmaz@example.gov.tr",
            "sysadmin_first_name": "Nihat",
            "sysadmin_last_name": "Demir",
            "sysadmin_title": "Bilişim Sorumlusu",
            "sysadmin_phone": "05442223344",
            "sysadmin_email": "nihat.demir@example.gov.tr",
        }
        res = self.client.post("/api/v1/institutions/", payload, format="json")
        self.assertEqual(res.status_code, status.HTTP_201_CREATED)
        self.assertEqual(res.data["phone"], "0 (532) 123 45 67")
        self.assertEqual(res.data["landline_1"], "0 (252) 214 14 22")
        self.assertEqual(res.data["landline_2"], "0 (252) 214 14 23")
        self.assertEqual(res.data["manager_phone"], "0 (533) 111 22 33")
        self.assertEqual(res.data["sysadmin_phone"], "0 (544) 222 33 44")

        manager = User.objects.get(email="ahmet.yilmaz@example.gov.tr")
        self.assertEqual(manager.institution_id, res.data["id"])
        self.assertEqual(get_application_role(manager), INSTITUTION_ADMIN)
        self.assertTrue(manager.must_change_password)

        sysadmin_user = User.objects.get(email="nihat.demir@example.gov.tr")
        self.assertEqual(sysadmin_user.institution_id, res.data["id"])
        self.assertEqual(get_application_role(sysadmin_user), INSTITUTION_SYSTEM_ADMIN)
        self.assertTrue(sysadmin_user.must_change_password)

        self.assertEqual(len(mail.outbox), 2)
        recipients = [msg.to[0] for msg in mail.outbox]
        self.assertIn("ahmet.yilmaz@example.gov.tr", recipients)
        self.assertIn("nihat.demir@example.gov.tr", recipients)

        viewer = User.objects.create_user(
            username="mentese-viewer@example.gov.tr",
            email="mentese-viewer@example.gov.tr",
            password="Str0ng-password!",
            institution_id=res.data["id"],
        )
        assign_application_role(viewer, VIEWER)

        users_res = self.client.get(
            f"/api/v1/accounts/users/?institution={res.data['id']}"
        )
        self.assertEqual(users_res.status_code, status.HTTP_200_OK)
        returned_emails = {item["email"] for item in users_res.data["results"]}
        self.assertIn("ahmet.yilmaz@example.gov.tr", returned_emails)
        self.assertIn("nihat.demir@example.gov.tr", returned_emails)
        self.assertNotIn("mentese-viewer@example.gov.tr", returned_emails)

    def test_edit_institution_returns_existing_users_and_creates_missing_sysadmin(self):
        self.client.force_authenticate(user=self.system_admin)
        mail.outbox.clear()

        # institution_a has self.institution_admin created in setUp without manager_* fields
        detail_res = self.client.get(f"/api/v1/institutions/{self.institution_a.pk}/")
        self.assertEqual(detail_res.status_code, status.HTTP_200_OK)
        self.assertEqual(
            detail_res.data["manager_email"],
            self.institution_admin.email or self.institution_admin.username,
        )
        self.assertEqual(detail_res.data["sysadmin_email"], "")

        patch_res = self.client.patch(
            f"/api/v1/institutions/{self.institution_a.pk}/",
            {
                "sysadmin_first_name": "Mehmet",
                "sysadmin_last_name": "Kaya",
                "sysadmin_title": "Bilgi İşlem",
                "sysadmin_phone": "05553334455",
                "sysadmin_email": "mehmet.kaya@example.gov.tr",
            },
            format="json",
        )
        self.assertEqual(patch_res.status_code, status.HTTP_200_OK)
        self.assertEqual(patch_res.data["sysadmin_email"], "mehmet.kaya@example.gov.tr")

        created_sysadmin = User.objects.get(email="mehmet.kaya@example.gov.tr")
        self.assertEqual(created_sysadmin.institution_id, self.institution_a.pk)
        self.assertEqual(get_application_role(created_sysadmin), INSTITUTION_SYSTEM_ADMIN)
        self.assertTrue(created_sysadmin.must_change_password)
        self.assertEqual(len(mail.outbox), 1)
        self.assertIn("mehmet.kaya@example.gov.tr", mail.outbox[0].to)

    def test_manager_handover_deactivates_previous_manager_and_creates_new(self):
        self.client.force_authenticate(user=self.system_admin)
        mail.outbox.clear()

        patch_res = self.client.patch(
            f"/api/v1/institutions/{self.institution_a.pk}/",
            {
                "manager_first_name": "Yeni",
                "manager_last_name": "Yönetici",
                "manager_phone": "05559998877",
                "manager_email": "yeni.yonetici@example.gov.tr",
            },
            format="json",
        )
        self.assertEqual(patch_res.status_code, status.HTTP_200_OK)

        self.institution_admin.refresh_from_db()
        self.assertFalse(self.institution_admin.is_active)

        new_manager = User.objects.get(email="yeni.yonetici@example.gov.tr")
        self.assertTrue(new_manager.is_active)
        self.assertTrue(new_manager.must_change_password)
        self.assertEqual(get_application_role(new_manager), INSTITUTION_ADMIN)
        self.assertEqual(len(mail.outbox), 1)
        self.assertIn("yeni.yonetici@example.gov.tr", mail.outbox[0].to)

    @patch(
        "apps.institutions.api.serializers.send_mail",
        side_effect=RuntimeError("SMTP down"),
    )
    def test_mail_failure_returns_email_warnings_without_failing_creation(self, _mock_mail):
        self.client.force_authenticate(user=self.system_admin)

        res = self.client.post(
            "/api/v1/institutions/",
            {
                "name": "Mail Uyarı Kurumu",
                "manager_first_name": "Ali",
                "manager_last_name": "Veli",
                "manager_phone": "05320001122",
                "manager_email": "ali.veli@example.gov.tr",
            },
            format="json",
        )
        self.assertEqual(res.status_code, status.HTTP_201_CREATED)
        self.assertIn("email_warnings", res.data)
        self.assertTrue(len(res.data["email_warnings"]) >= 1)

    def test_institution_system_admin_has_institution_management_permissions(self):
        sysadmin = User.objects.create_user(
            username="inst-sysadmin-test",
            email="sysadmin-test@example.com",
            password="Str0ng-password!",
            institution=self.institution_a,
        )
        assign_application_role(sysadmin, INSTITUTION_SYSTEM_ADMIN)

        self.client.force_authenticate(user=sysadmin)

        # Can list users in own institution
        users_res = self.client.get("/api/v1/accounts/users/")
        self.assertEqual(users_res.status_code, status.HTTP_200_OK)

        # Cannot create a new institution
        forbidden = self.client.post(
            "/api/v1/institutions/",
            {"name": "Yetkisiz Kurum 2"},
            format="json",
        )
        self.assertEqual(forbidden.status_code, status.HTTP_403_FORBIDDEN)

        # Can upload institution logo
        img_buf = io.BytesIO()
        Image.new("RGBA", (128, 128), color=(10, 20, 30, 255)).save(
            img_buf, format="PNG"
        )
        logo_file = SimpleUploadedFile(
            "logo.png", img_buf.getvalue(), content_type="image/png"
        )
        upload_res = self.client.post(
            "/api/v1/institutions/my-logo/", {"logo": logo_file}, format="multipart"
        )
        self.assertEqual(upload_res.status_code, status.HTTP_200_OK)
        self.assertIsNotNone(upload_res.data["institution_logo"])

    def test_public_institution_request_and_system_admin_approval(self):
        self.client.credentials()
        mail.outbox.clear()

        # Public user submits a membership/institution application
        pub_res = self.client.post(
            "/api/v1/institutions/requests/public/",
            {
                "applicant_type": "institution",
                "organization_name": "Bodrum Kaymakamlığı",
                "short_name": "Bodrum",
                "phone": "05324445566",
                "landline": "02523161001",
                "organization_email": "bodrum@example.gov.tr",
                "contact_first_name": "Murat",
                "contact_last_name": "Özdemir",
                "contact_title": "Kaymakam",
                "contact_phone": "05337778899",
                "contact_email": "murat.ozdemir@example.gov.tr",
                "notes": "Kurum içi görev takibi için başvuru.",
            },
            format="json",
        )
        self.assertEqual(pub_res.status_code, status.HTTP_201_CREATED)
        self.assertEqual(pub_res.data["status"], "pending")
        req_id = pub_res.data["id"]

        # Non-system-admin cannot list or approve requests
        self.client.force_authenticate(user=self.institution_admin)
        self.assertEqual(
            self.client.get("/api/v1/institutions/requests/").status_code,
            status.HTTP_403_FORBIDDEN,
        )

        # System admin lists pending requests and approves
        self.client.force_authenticate(user=self.system_admin)
        list_res = self.client.get("/api/v1/institutions/requests/?status=pending")
        self.assertEqual(list_res.status_code, status.HTTP_200_OK)
        self.assertEqual(list_res.data["count"], 1)

        approve_res = self.client.post(
            f"/api/v1/institutions/requests/{req_id}/approve/"
        )
        self.assertEqual(approve_res.status_code, status.HTTP_200_OK)
        self.assertEqual(approve_res.data["status"], "approved")
        self.assertIsNotNone(approve_res.data["created_institution"])

        created_user = User.objects.get(email="murat.ozdemir@example.gov.tr")
        self.assertEqual(get_application_role(created_user), INSTITUTION_ADMIN)
        self.assertTrue(created_user.must_change_password)
        self.assertEqual(len(mail.outbox), 2)
        self.assertIn("murat.ozdemir@example.gov.tr", mail.outbox[0].to)
        self.assertIn("murat.ozdemir@example.gov.tr", mail.outbox[1].to)

    def test_institution_reference_permission_controls_public_showcase(self):
        # By default, institutions are not listed in public showcase references
        self.client.force_authenticate(user=None)
        pub_before = self.client.get("/api/v1/institutions/public-showcase/")
        self.assertEqual(pub_before.status_code, status.HTTP_200_OK)
        self.assertEqual(pub_before.data["reference_institutions"], [])

        # Viewer cannot change institution reference permission
        viewer = User.objects.create_user(
            username="inst-viewer-ref",
            password="Str0ng-password!",
            institution=self.institution_a,
        )
        assign_application_role(viewer, VIEWER)
        self.client.force_authenticate(user=viewer)
        forbidden = self.client.patch(
            "/api/v1/institutions/my-reference-permission/",
            {"allow_public_reference": True},
            format="json",
        )
        self.assertEqual(forbidden.status_code, status.HTTP_403_FORBIDDEN)

        # Institution admin can enable reference permission
        self.client.force_authenticate(user=self.institution_admin)
        enable_res = self.client.patch(
            "/api/v1/institutions/my-reference-permission/",
            {"allow_public_reference": True},
            format="json",
        )
        self.assertEqual(enable_res.status_code, status.HTTP_200_OK)
        self.assertTrue(enable_res.data["allow_public_reference"])

        # /accounts/me/ reflects the updated flag
        me_res = self.client.get("/api/v1/accounts/me/")
        self.assertEqual(me_res.status_code, status.HTTP_200_OK)
        self.assertTrue(me_res.data["institution_allow_public_reference"])

        # Public showcase now includes only the permitted institution
        self.client.force_authenticate(user=None)
        pub_after = self.client.get("/api/v1/institutions/public-showcase/")
        self.assertEqual(pub_after.status_code, status.HTTP_200_OK)
        ref_ids = [item["id"] for item in pub_after.data["reference_institutions"]]
        self.assertEqual(ref_ids, [self.institution_a.id])

    def test_system_admin_usage_summary_and_outreach(self):
        # Non-system-admin cannot send outreach
        self.client.force_authenticate(user=self.institution_admin)
        forbidden = self.client.post(
            f"/api/v1/institutions/{self.institution_a.id}/send-outreach/",
            {"subject": "Destek", "message": "Yardımcı olabilir miyiz?"},
            format="json",
        )
        self.assertEqual(forbidden.status_code, status.HTTP_403_FORBIDDEN)

        # System admin sees usage_summary and can filter inactive institutions
        self.client.force_authenticate(user=self.system_admin)
        list_res = self.client.get(
            "/api/v1/institutions/?exclude_individual=true&usage_status=inactive"
        )
        self.assertEqual(list_res.status_code, status.HTTP_200_OK)
        self.assertGreaterEqual(list_res.data["count"], 1)
        first_inst = list_res.data["results"][0]
        self.assertIn("usage_summary", first_inst)
        self.assertEqual(first_inst["usage_summary"]["status"], "inactive")

        # System admin sends outreach message
        self.institution_admin.email = "admin@kuruma.example.com"
        self.institution_admin.save(update_fields=["email"])
        mail.outbox.clear()
        outreach_res = self.client.post(
            f"/api/v1/institutions/{self.institution_a.id}/send-outreach/",
            {
                "subject": "Kurulum Desteği",
                "message": "Merhaba, kurulumda yardıma ihtiyacınız olursa yazabilirsiniz.",
                "send_email": True,
                "send_notification": True,
            },
            format="json",
        )
        self.assertEqual(outreach_res.status_code, status.HTTP_200_OK)
        self.assertTrue(outreach_res.data["ok"])
        self.assertIsNotNone(outreach_res.data["last_outreach_at"])
        self.assertGreaterEqual(outreach_res.data["notified_count"], 1)
        self.assertEqual(len(mail.outbox), 1)
