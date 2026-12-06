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
from apps.institutions.models import Institution
from apps.official_notes.models import OfficialNote


User = get_user_model()


class OfficialNoteApiRoutingTests(SimpleTestCase):
    def test_official_notes_collection_resolves_to_list_endpoint(self):
        match = resolve("/api/v1/official-notes/")
        self.assertEqual(match.url_name, "official-note-list")


class OfficialNoteApiTests(APITestCase):
    def setUp(self):
        self.institution = Institution.objects.create(name="Kurum A")
        self.other_institution = Institution.objects.create(name="Kurum B")

        self.secretary = User.objects.create_user(
            username="note-secretary",
            password="Str0ng-password!",
            institution=self.institution,
        )
        assign_application_role(self.secretary, PRIVATE_SECRETARY)

        self.viewer = User.objects.create_user(
            username="note-viewer",
            password="Str0ng-password!",
            institution=self.institution,
        )
        assign_application_role(self.viewer, VIEWER)

        self.outsider = User.objects.create_user(
            username="note-outsider",
            password="Str0ng-password!",
            institution=self.other_institution,
        )
        assign_application_role(self.outsider, INSTITUTION_ADMIN)

        self.client.force_authenticate(user=self.secretary)

    def test_list_is_scoped_to_users_institution(self):
        own_note = OfficialNote.objects.create(
            title="Kaymakam Bey'e Hatırlat",
            content="Yarın saat 14:00 su deposu konusu gündeme alınacak.",
            institution=self.institution,
            created_by=self.secretary,
            priority="urgent",
        )
        OfficialNote.objects.create(
            title="Diğer kurum notu",
            content="Gizli",
            institution=self.other_institution,
            created_by=self.outsider,
        )

        res = self.client.get("/api/v1/official-notes/")
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertEqual([item["id"] for item in res.data["results"]], [own_note.id])

    def test_secretary_can_create_pin_resolve_and_delete_note(self):
        create_res = self.client.post(
            "/api/v1/official-notes/",
            {
                "title": "Kaymakam Bey'e Hatırlat",
                "content": "Muhtarlar toplantısında su deposu konusu gündeme alınacak.",
                "priority": "urgent",
            },
            format="json",
        )
        self.assertEqual(create_res.status_code, status.HTTP_201_CREATED)
        note_id = create_res.data["id"]
        self.assertEqual(create_res.data["institution"], self.institution.pk)

        pin_res = self.client.post(f"/api/v1/official-notes/{note_id}/toggle-pin/")
        self.assertEqual(pin_res.status_code, status.HTTP_200_OK)
        self.assertTrue(pin_res.data["is_pinned"])

        resolve_res = self.client.post(
            f"/api/v1/official-notes/{note_id}/toggle-resolve/"
        )
        self.assertEqual(resolve_res.status_code, status.HTTP_200_OK)
        self.assertTrue(resolve_res.data["is_resolved"])
        self.assertIsNotNone(resolve_res.data["resolved_at"])

        delete_res = self.client.delete(f"/api/v1/official-notes/{note_id}/")
        self.assertEqual(delete_res.status_code, status.HTTP_204_NO_CONTENT)

    def test_institution_user_can_create_own_note_but_not_modify_others(self):
        manager_note = OfficialNote.objects.create(
            title="Yönetici Notu",
            content="Gizli",
            institution=self.institution,
            created_by=self.secretary,
        )
        self.client.force_authenticate(user=self.viewer)

        create_res = self.client.post(
            "/api/v1/official-notes/",
            {"title": "Kullanıcı Hatırlatması", "content": "Kendi notum"},
            format="json",
        )
        self.assertEqual(create_res.status_code, status.HTTP_201_CREATED)
        self.assertEqual(create_res.data["created_by"], self.viewer.pk)

        own_id = create_res.data["id"]
        own_resolve = self.client.post(
            f"/api/v1/official-notes/{own_id}/toggle-resolve/"
        )
        self.assertEqual(own_resolve.status_code, status.HTTP_200_OK)

        other_edit = self.client.patch(
            f"/api/v1/official-notes/{manager_note.id}/",
            {"title": "Yetkisiz değişiklik"},
            format="json",
        )
        self.assertEqual(other_edit.status_code, status.HTTP_403_FORBIDDEN)

        other_resolve = self.client.post(
            f"/api/v1/official-notes/{manager_note.id}/toggle-resolve/"
        )
        self.assertEqual(other_resolve.status_code, status.HTTP_403_FORBIDDEN)
