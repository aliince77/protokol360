from datetime import date, time

from django.contrib.auth import get_user_model
from rest_framework import status
from rest_framework.test import APITestCase

from apps.accounts.rbac import INSTITUTION_ADMIN, PERSONNEL, assign_application_role
from apps.institutions.models import Institution
from apps.notifications.models import Notification
from apps.visits.models import Visit


class VisitApiTests(APITestCase):
    def setUp(self):
        User = get_user_model()
        self.inst = Institution.objects.create(name="Menteşe Kaymakamlığı")
        self.other_inst = Institution.objects.create(name="Diğer Kurum")

        self.manager = User.objects.create_user(
            username="kaymakam",
            password="Password123!",
            institution=self.inst,
        )
        assign_application_role(self.manager, INSTITUTION_ADMIN)

        self.staff = User.objects.create_user(
            username="personel",
            password="Password123!",
            institution=self.inst,
        )
        assign_application_role(self.staff, PERSONNEL)

        self.outsider = User.objects.create_user(
            username="outsider",
            password="Password123!",
            institution=self.other_inst,
        )
        assign_application_role(self.outsider, INSTITUTION_ADMIN)

    def test_manager_can_create_incoming_and_outgoing_visits_with_notifications(self):
        self.client.force_authenticate(user=self.manager)
        response = self.client.post(
            "/api/v1/visits/",
            {
                "direction": "incoming",
                "visitor_name": "Ahmet Yılmaz",
                "visitor_title": "Muhtar",
                "phone": "05321234567",
                "guest_count": 3,
                "visit_date": "2026-12-25",
                "visit_time": "10:30",
                "location": "Kaymakamlık Makamı",
                "purpose": "Mahalle talepleri",
            },
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(response.data["direction"], "incoming")
        self.assertEqual(response.data["guest_count"], 3)
        self.assertTrue(
            Notification.objects.filter(
                recipient=self.manager, title="Yeni Gelen Misafir"
            ).exists()
        )
        self.assertTrue(
            Notification.objects.filter(
                recipient=self.staff, title="Yeni Gelen Misafir"
            ).exists()
        )

    def test_institution_isolation_and_personnel_read_only(self):
        Visit.objects.create(
            institution=self.inst,
            created_by=self.manager,
            direction="outgoing",
            visitor_name="Şehit Ailesi Ziyareti",
            visit_date=date(2026, 12, 26),
            visit_time=time(14, 0),
        )
        Visit.objects.create(
            institution=self.other_inst,
            created_by=self.outsider,
            direction="incoming",
            visitor_name="Diğer Kurum Misafiri",
            visit_date=date(2026, 12, 26),
        )

        self.client.force_authenticate(user=self.staff)
        list_res = self.client.get("/api/v1/visits/")
        self.assertEqual(list_res.status_code, status.HTTP_200_OK)
        results = list_res.data.get("results", list_res.data)
        self.assertEqual(len(results), 1)
        self.assertEqual(results[0]["visitor_name"], "Şehit Ailesi Ziyareti")

        create_res = self.client.post(
            "/api/v1/visits/",
            {
                "direction": "incoming",
                "visitor_name": "Yetkisiz",
                "visit_date": "2026-12-27",
            },
            format="json",
        )
        self.assertEqual(create_res.status_code, status.HTTP_403_FORBIDDEN)
