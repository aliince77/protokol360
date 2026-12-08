from django.contrib.auth import get_user_model
from rest_framework import status
from rest_framework.test import APITestCase

from apps.accounts.rbac import (
    INSTITUTION_ADMIN,
    PERSONNEL,
    PRIVATE_SECRETARY,
    SYSTEM_ADMIN,
    assign_application_role,
)
from apps.institutions.models import Institution
from apps.notifications.models import Notification

User = get_user_model()


class ChatApiTests(APITestCase):
    def setUp(self):
        self.inst_a = Institution.objects.create(name="Kurum A")
        self.inst_b = Institution.objects.create(name="Kurum B")

        self.manager = User.objects.create_user(
            username="chat-manager",
            password="Str0ng-password!",
            first_name="Ali",
            last_name="YILMAZ",
            institution=self.inst_a,
        )
        assign_application_role(self.manager, INSTITUTION_ADMIN)

        self.secretary = User.objects.create_user(
            username="chat-secretary",
            password="Str0ng-password!",
            first_name="Neşe",
            last_name="AKMEŞE",
            institution=self.inst_a,
        )
        assign_application_role(self.secretary, PRIVATE_SECRETARY)

        self.driver = User.objects.create_user(
            username="chat-driver",
            password="Str0ng-password!",
            first_name="Hasan",
            last_name="KAYA",
            title="Makam Şoförü",
            institution=self.inst_a,
        )
        assign_application_role(self.driver, PERSONNEL)

        self.outsider = User.objects.create_user(
            username="chat-outsider",
            password="Str0ng-password!",
            institution=self.inst_b,
        )
        assign_application_role(self.outsider, PERSONNEL)

        self.sys_admin = User.objects.create_user(
            username="chat-sysadmin",
            password="Str0ng-password!",
        )
        assign_application_role(self.sys_admin, SYSTEM_ADMIN)

    def test_direct_messages_are_strictly_private_between_two_users(self):
        # Private secretary sends urgent message to driver without involving manager
        self.client.force_authenticate(user=self.secretary)
        send_res = self.client.post(
            "/api/v1/chat/messages/",
            {
                "recipient": self.driver.pk,
                "body": "Şu an neredesiniz, makama ne zaman gelirsiniz? Bekleyen imzalar var.",
                "is_urgent": True,
            },
            format="json",
        )
        self.assertEqual(send_res.status_code, status.HTTP_201_CREATED)
        self.assertTrue(send_res.data["is_urgent"])
        self.assertTrue(
            Notification.objects.filter(
                recipient=self.driver,
                title="Acil Kurum İçi Mesaj",
            ).exists()
        )

        # Driver sees unread count and reads the message
        self.client.force_authenticate(user=self.driver)
        peers_res = self.client.get("/api/v1/chat/peers/")
        self.assertEqual(peers_res.status_code, status.HTTP_200_OK)
        self.assertEqual(peers_res.data["total_unread"], 1)
        peer_ids = {p["id"] for p in peers_res.data["peers"]}
        self.assertNotIn(self.outsider.pk, peer_ids)

        thread_res = self.client.get(
            f"/api/v1/chat/messages/?peer_id={self.secretary.pk}"
        )
        self.assertEqual(thread_res.status_code, status.HTTP_200_OK)
        self.assertEqual(len(thread_res.data), 1)
        self.assertIn("Bekleyen imzalar var", thread_res.data[0]["body"])

        # Manager CANNOT see the private thread between secretary and driver
        self.client.force_authenticate(user=self.manager)
        mgr_to_driver = self.client.get(
            f"/api/v1/chat/messages/?peer_id={self.driver.pk}"
        )
        self.assertEqual(mgr_to_driver.status_code, status.HTTP_200_OK)
        self.assertEqual(len(mgr_to_driver.data), 0)

        # Outsider from Kurum B cannot message Kurum A users
        self.client.force_authenticate(user=self.outsider)
        cross_res = self.client.post(
            "/api/v1/chat/messages/",
            {"recipient": self.driver.pk, "body": "Yetkisiz"},
            format="json",
        )
        self.assertEqual(cross_res.status_code, status.HTTP_400_BAD_REQUEST)

    def test_broadcast_and_bulk_direct_messages(self):
        # Manager sends bulk direct message to both secretary and driver
        self.client.force_authenticate(user=self.manager)
        bulk_res = self.client.post(
            "/api/v1/chat/messages/",
            {
                "recipient_ids": [self.secretary.pk, self.driver.pk],
                "body": "Saat 14:00'te valilik ziyareti var.",
            },
            format="json",
        )
        self.assertEqual(bulk_res.status_code, status.HTTP_201_CREATED)
        self.assertEqual(len(bulk_res.data), 2)

        # Broadcast to whole institution
        b_res = self.client.post(
            "/api/v1/chat/messages/",
            {
                "is_broadcast": True,
                "body": "Tüm birimlerin dikkatine: saat 16:00'da toplantı var.",
            },
            format="json",
        )
        self.assertEqual(b_res.status_code, status.HTTP_201_CREATED)

        # Driver sees the broadcast, outsider does not
        self.client.force_authenticate(user=self.driver)
        drv_b = self.client.get("/api/v1/chat/messages/?channel=broadcast")
        self.assertEqual(drv_b.status_code, status.HTTP_200_OK)
        self.assertEqual(len(drv_b.data), 1)

        self.client.force_authenticate(user=self.outsider)
        out_b = self.client.get("/api/v1/chat/messages/?channel=broadcast")
        self.assertEqual(out_b.status_code, status.HTTP_200_OK)
        self.assertEqual(len(out_b.data), 0)
