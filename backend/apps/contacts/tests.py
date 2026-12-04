from django.test import SimpleTestCase
from django.urls import resolve


class ContactApiRoutingTests(SimpleTestCase):
    def test_contacts_collection_url_resolves_to_list_endpoint(self):
        match = resolve("/api/v1/contacts/")

        self.assertEqual(match.url_name, "contact-list")
