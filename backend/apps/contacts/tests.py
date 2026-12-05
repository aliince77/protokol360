from django.contrib.auth import get_user_model
from django.test import SimpleTestCase
from django.urls import resolve
from rest_framework import status
from rest_framework.test import APITestCase
from apps.accounts.rbac import PRIVATE_SECRETARY, SYSTEM_ADMIN, assign_application_role
from apps.contacts.models import Contact, ContactCategory
from apps.institutions.models import Institution


class ContactApiRoutingTests(SimpleTestCase):
    def test_contacts_collection_url_resolves_to_list_endpoint(self):
        match = resolve("/api/v1/contacts/")

        self.assertEqual(match.url_name, "contact-list")

    def test_contact_options_url_resolves_to_lookup_endpoint(self):
        match = resolve("/api/v1/contacts/options/")

        self.assertEqual(match.url_name, "contact-options")


class ContactApiTests(APITestCase):
    def setUp(self):
        user = get_user_model().objects.create_user(username="contacts-test-user")
        self.institution = Institution.objects.create(name="Test Institution")
        user.institution = self.institution
        user.save(update_fields=["institution"])
        assign_application_role(user, PRIVATE_SECRETARY)
        self.client.force_authenticate(user=user)
        self.category = ContactCategory.objects.create(name="Test Category")

    def test_contacts_can_be_created_read_updated_and_deleted(self):
        create_response = self.client.post(
            "/api/v1/contacts/",
            {
                "first_name": "Ada",
                "last_name": "Test",
                "email": "ada@example.test",
                "phone": None,
                "mobile_phone": None,
                "title": None,
                "notes": None,
                "is_favorite": False,
                "is_active": True,
                "institution": self.institution.pk,
                "category": self.category.pk,
            },
            format="json",
        )

        self.assertEqual(create_response.status_code, status.HTTP_201_CREATED)
        contact_id = create_response.data["id"]
        self.assertEqual(
            Contact.objects.get(pk=contact_id).owner_institution_id,
            self.institution.pk,
        )
        self.assertEqual(
            create_response.data["institution_name"], "Test Institution"
        )

        list_response = self.client.get("/api/v1/contacts/")
        detail_response = self.client.get(f"/api/v1/contacts/{contact_id}/")

        self.assertEqual(list_response.status_code, status.HTTP_200_OK)
        self.assertEqual(detail_response.status_code, status.HTTP_200_OK)
        self.assertEqual(detail_response.data["first_name"], "Ada")

        update_response = self.client.patch(
            f"/api/v1/contacts/{contact_id}/",
            {"first_name": "Updated"},
            format="json",
        )
        self.assertEqual(update_response.status_code, status.HTTP_200_OK)
        self.assertEqual(update_response.data["first_name"], "Updated")
        self.assertEqual(update_response.data["institution"], self.institution.pk)

        delete_response = self.client.delete(f"/api/v1/contacts/{contact_id}/")
        self.assertEqual(delete_response.status_code, status.HTTP_204_NO_CONTENT)
        self.assertFalse(Contact.objects.filter(pk=contact_id).exists())

    def test_contact_list_only_includes_records_owned_by_users_institution(self):
        other_institution = Institution.objects.create(name="Other Institution")
        Contact.objects.create(
            first_name="Visible",
            owner_institution=self.institution,
        )
        Contact.objects.create(
            first_name="Private",
            owner_institution=other_institution,
        )
        Contact.objects.create(first_name="Unassigned")

        response = self.client.get("/api/v1/contacts/")

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(
            [contact["first_name"] for contact in response.data["results"]],
            ["Visible"],
        )

    def test_contact_list_supports_pagination(self):
        for index in range(3):
            Contact.objects.create(
                first_name=f"Kişi{index}",
                owner_institution=self.institution,
            )

        page1 = self.client.get("/api/v1/contacts/?page_size=2&page=1")
        self.assertEqual(page1.status_code, status.HTTP_200_OK)
        self.assertEqual(page1.data["count"], 3)
        self.assertEqual(len(page1.data["results"]), 2)
        self.assertIsNotNone(page1.data["next"])
        self.assertIsNone(page1.data["previous"])

        page2 = self.client.get("/api/v1/contacts/?page_size=2&page=2")
        self.assertEqual(page2.status_code, status.HTTP_200_OK)
        self.assertEqual(len(page2.data["results"]), 1)
        self.assertIsNone(page2.data["next"])
        self.assertIsNotNone(page2.data["previous"])

    def test_viewer_can_read_contacts_but_cannot_change_them(self):
        viewer = get_user_model().objects.create_user(
            username="contacts-viewer",
            institution=self.institution,
        )
        assign_application_role(viewer, "Görüntüleyici")
        self.client.force_authenticate(user=viewer)

        read_response = self.client.get("/api/v1/contacts/")
        write_response = self.client.post(
            "/api/v1/contacts/",
            {"first_name": "Denied"},
            format="json",
        )

        self.assertEqual(read_response.status_code, status.HTTP_200_OK)
        self.assertEqual(write_response.status_code, status.HTTP_403_FORBIDDEN)

    def test_system_admin_can_assign_contact_to_an_institution(self):
        system_admin = get_user_model().objects.create_superuser(
            username="contact-owner-admin",
            password="Str0ng-password!",
        )
        self.client.force_authenticate(user=system_admin)

        response = self.client.post(
            "/api/v1/contacts/",
            {
                "first_name": "Kuruma Atanan",
                "owner_institution": self.institution.pk,
            },
            format="json",
        )

        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(
            Contact.objects.get(pk=response.data["id"]).owner_institution_id,
            self.institution.pk,
        )

    def test_contact_options_return_institutions_and_categories(self):
        response = self.client.get("/api/v1/contacts/options/")

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(
            response.data["institutions"],
            [
                {
                    "id": self.institution.pk,
                    "name": "Test Institution",
                    "is_active": True,
                }
            ],
        )
        self.assertEqual(
            response.data["categories"],
            [{"id": self.category.pk, "name": "Test Category"}],
        )

    def test_contact_options_can_create_institutions_and_categories(self):
        system_admin = get_user_model().objects.create_superuser(
            username="system-admin",
            password="Str0ng-password!",
        )
        self.client.force_authenticate(user=system_admin)
        institution_response = self.client.post(
            "/api/v1/contacts/options/",
            {"type": "institution", "name": "New Institution"},
            format="json",
        )
        category_response = self.client.post(
            "/api/v1/contacts/options/",
            {"type": "category", "name": "New Category"},
            format="json",
        )

        self.assertEqual(
            institution_response.status_code, status.HTTP_201_CREATED
        )
        institution = Institution.objects.get(name="New Institution")
        self.assertEqual(
            institution_response.data,
            {
                "id": institution.pk,
                "name": "New Institution",
                "is_active": True,
            },
        )
        self.assertEqual(category_response.status_code, status.HTTP_201_CREATED)
        category = ContactCategory.objects.get(name="New Category")
        self.assertEqual(
            category_response.data,
            {
                "id": category.pk,
                "name": "New Category",
            },
        )

        duplicate_response = self.client.post(
            "/api/v1/contacts/options/",
            {"type": "category", "name": "new category"},
            format="json",
        )
        self.assertEqual(duplicate_response.status_code, status.HTTP_200_OK)
        self.assertEqual(
            duplicate_response.data["id"], category_response.data["id"]
        )

    def test_contact_options_reject_category_names_over_model_limit(self):
        response = self.client.post(
            "/api/v1/contacts/options/",
            {"type": "category", "name": "x" * 101},
            format="json",
        )

        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("name", response.data)
