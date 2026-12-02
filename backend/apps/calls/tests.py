from django.test import TestCase

from apps.calls.models import CallLog
from apps.contacts.models import Contact


class CallLogModelTests(TestCase):
    def test_str_uses_contact_display_name(self):
        contact = Contact(first_name="Ali", last_name="Ince")
        call_log = CallLog(contact=contact, call_type="incoming")

        self.assertIn("Ali Ince", str(call_log))
