import io
from PIL import Image
from django.contrib.auth import get_user_model
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import SimpleTestCase
from django.urls import resolve
from rest_framework import status
from rest_framework.test import APITestCase

from apps.accounts.rbac import (
    INSTITUTION_ADMIN,
    SYSTEM_ADMIN,
    VIEWER,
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
