from django.contrib.auth import get_user_model
from django.test import SimpleTestCase
from django.urls import resolve
from rest_framework import status
from rest_framework.test import APITestCase

from apps.accounts.rbac import PERSONNEL, assign_application_role
from apps.institutions.models import Institution
from apps.notifications.models import Notification


User = get_user_model()


class NotificationApiRoutingTests(SimpleTestCase):
    def test_notifications_collection_resolves_to_list_endpoint(self):
        match = resolve("/api/v1/notifications/")
        self.assertEqual(match.url_name, "notification-list")


class NotificationApiTests(APITestCase):
    def setUp(self):
        self.institution = Institution.objects.create(name="Kurum A")
        self.user = User.objects.create_user(
            username="notif-user",
            password="Str0ng-password!",
            institution=self.institution,
        )
        assign_application_role(self.user, PERSONNEL)

        self.other_user = User.objects.create_user(
            username="notif-other",
            password="Str0ng-password!",
            institution=self.institution,
        )
        assign_application_role(self.other_user, PERSONNEL)
        self.client.force_authenticate(user=self.user)

    def test_user_only_sees_own_notifications_and_can_mark_read(self):
        own_notif = Notification.objects.create(
            recipient=self.user,
            institution=self.institution,
            title="Yeni görev atandı",
            message="Haftalık rapor",
            link="/tasks",
        )
        Notification.objects.create(
            recipient=self.other_user,
            institution=self.institution,
            title="Başkasının bildirimi",
        )

        list_res = self.client.get("/api/v1/notifications/")
        self.assertEqual(list_res.status_code, status.HTTP_200_OK)
        self.assertEqual(
            [item["id"] for item in list_res.data["results"]], [own_notif.id]
        )

        count_res = self.client.get("/api/v1/notifications/unread-count/")
        self.assertEqual(count_res.data["unread_count"], 1)

        read_res = self.client.post(f"/api/v1/notifications/{own_notif.id}/read/")
        self.assertEqual(read_res.status_code, status.HTTP_200_OK)
        self.assertTrue(read_res.data["is_read"])

        read_all_res = self.client.post("/api/v1/notifications/read-all/")
        self.assertEqual(read_all_res.status_code, status.HTTP_200_OK)
        self.assertEqual(
            self.client.get("/api/v1/notifications/unread-count/").data[
                "unread_count"
            ],
            0,
        )
