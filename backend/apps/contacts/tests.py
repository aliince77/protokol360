from django.contrib.auth import get_user_model
from django.test import SimpleTestCase
from django.urls import resolve
from rest_framework import status
from rest_framework.test import APITestCase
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
        self.client.force_authenticate(user=user)
        self.institution = Institution.objects.create(name="Test Institution")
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
