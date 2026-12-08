from django.contrib.auth import get_user_model
from django.test import SimpleTestCase
from django.urls import resolve
from rest_framework import status
from rest_framework.test import APITestCase

from apps.accounts.rbac import (
    INSTITUTION_ADMIN,
    PERSONNEL,
    PRIVATE_SECRETARY,
    VIEWER,
    assign_application_role,
)
from apps.institutions.models import Institution
from apps.notifications.models import Notification
from apps.tasks.models import Task, TaskComment


User = get_user_model()


class TaskApiRoutingTests(SimpleTestCase):
    def test_tasks_collection_resolves_to_list_endpoint(self):
        match = resolve("/api/v1/tasks/")
        self.assertEqual(match.url_name, "task-list")


class TaskApiTests(APITestCase):
    def setUp(self):
        self.institution = Institution.objects.create(name="Kurum A")
        self.other_institution = Institution.objects.create(name="Kurum B")

        self.manager = User.objects.create_user(
            username="task-manager",
            password="Str0ng-password!",
            first_name="Ayşe",
            last_name="Demir",
            institution=self.institution,
        )
        assign_application_role(self.manager, INSTITUTION_ADMIN)

        self.secretary = User.objects.create_user(
            username="task-secretary",
            password="Str0ng-password!",
            first_name="Mehmet",
            last_name="Kaya",
            institution=self.institution,
        )
        assign_application_role(self.secretary, PRIVATE_SECRETARY)

        self.personnel = User.objects.create_user(
            username="task-personnel",
            password="Str0ng-password!",
            first_name="Zeynep",
            last_name="Yılmaz",
            institution=self.institution,
        )
        assign_application_role(self.personnel, PERSONNEL)

        self.other_personnel = User.objects.create_user(
            username="task-other-personnel",
            password="Str0ng-password!",
            institution=self.institution,
        )
        assign_application_role(self.other_personnel, PERSONNEL)

        self.viewer = User.objects.create_user(
            username="task-viewer",
            password="Str0ng-password!",
            institution=self.institution,
        )
        assign_application_role(self.viewer, VIEWER)

        self.outsider = User.objects.create_user(
            username="task-outsider",
            password="Str0ng-password!",
            institution=self.other_institution,
        )
        assign_application_role(self.outsider, INSTITUTION_ADMIN)

        self.client.force_authenticate(user=self.manager)

    def create_task(self, **overrides):
        values = {
            "title": "Haftalık rapor hazırlanması",
            "description": "Kurum verilerini derle",
            "assigned_to": self.personnel,
            "created_by": self.manager,
            "institution": self.institution,
            "priority": "medium",
            "status": "pending",
        }
        values.update(overrides)
        return Task.objects.create(**values)

    def test_list_is_scoped_to_users_institution(self):
        own_task = self.create_task()
        self.create_task(
            title="Diğer kurum görevi",
            created_by=self.outsider,
            assigned_to=self.outsider,
            institution=self.other_institution,
        )

        response = self.client.get("/api/v1/tasks/")

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(
            [item["id"] for item in response.data["results"]], [own_task.id]
        )

    def test_private_secretary_can_create_and_update_task(self):
        self.client.force_authenticate(user=self.secretary)
        create_response = self.client.post(
            "/api/v1/tasks/",
            {
                "title": "Valilik yazısı",
                "description": "Resmi yazı taslağı",
                "assigned_to": self.personnel.pk,
                "priority": "high",
                "status": "pending",
            },
            format="json",
        )

        self.assertEqual(create_response.status_code, status.HTTP_201_CREATED)
        task_id = create_response.data["id"]
        self.assertEqual(create_response.data["institution"], self.institution.pk)
        self.assertEqual(create_response.data["assigned_to"], self.personnel.pk)

        update_response = self.client.patch(
            f"/api/v1/tasks/{task_id}/",
            {"priority": "critical"},
            format="json",
        )
        self.assertEqual(update_response.status_code, status.HTTP_200_OK)
        self.assertEqual(update_response.data["priority"], "critical")

    def test_cannot_assign_user_from_other_institution(self):
        response = self.client.post(
            "/api/v1/tasks/",
            {
                "title": "Geçersiz atama",
                "assigned_to": self.outsider.pk,
            },
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_manager_can_cancel_task_but_not_delete(self):
        task = self.create_task()

        delete_response = self.client.delete(f"/api/v1/tasks/{task.id}/")
        self.assertEqual(
            delete_response.status_code, status.HTTP_405_METHOD_NOT_ALLOWED
        )

        cancel_response = self.client.post(f"/api/v1/tasks/{task.id}/cancel/")
        self.assertEqual(cancel_response.status_code, status.HTTP_200_OK)
        self.assertEqual(cancel_response.data["status"], "cancelled")

        edit_cancelled = self.client.patch(
            f"/api/v1/tasks/{task.id}/",
            {"title": "Değişmemeli"},
            format="json",
        )
        self.assertEqual(edit_cancelled.status_code, status.HTTP_400_BAD_REQUEST)

    def test_personnel_can_update_own_task_status_and_add_comment_only(self):
        own_task = self.create_task(assigned_to=self.personnel)
        other_task = self.create_task(
            title="Başka personelin görevi",
            assigned_to=self.other_personnel,
        )

        self.client.force_authenticate(user=self.personnel)

        # Own task accept endpoint records accepted_at, accepted_by, and manager notification
        accept_res = self.client.post(f"/api/v1/tasks/{own_task.id}/accept/")
        self.assertEqual(accept_res.status_code, status.HTTP_200_OK)
        self.assertEqual(accept_res.data["status"], "in_progress")
        self.assertIsNotNone(accept_res.data["accepted_at"])
        self.assertEqual(accept_res.data["accepted_by"], self.personnel.pk)
        self.assertTrue(
            Notification.objects.filter(
                recipient=own_task.created_by,
                title="Görev Kabul Edildi",
            ).exists()
        )

        # Own task status update works
        status_res = self.client.patch(
            f"/api/v1/tasks/{own_task.id}/",
            {"status": "completed"},
            format="json",
        )
        self.assertEqual(status_res.status_code, status.HTTP_200_OK)
        self.assertEqual(status_res.data["status"], "completed")

        # Cannot cancel own task
        cancel_res = self.client.patch(
            f"/api/v1/tasks/{own_task.id}/",
            {"status": "cancelled"},
            format="json",
        )
        self.assertEqual(cancel_res.status_code, status.HTTP_403_FORBIDDEN)

        # Cannot edit title
        title_res = self.client.patch(
            f"/api/v1/tasks/{own_task.id}/",
            {"title": "Yetkisiz başlık"},
            format="json",
        )
        self.assertEqual(title_res.status_code, status.HTTP_403_FORBIDDEN)

        # Cannot see or update another user's task
        other_res = self.client.patch(
            f"/api/v1/tasks/{other_task.id}/",
            {"status": "completed"},
            format="json",
        )
        self.assertEqual(other_res.status_code, status.HTTP_404_NOT_FOUND)

        # Can comment on own task
        comment_res = self.client.post(
            f"/api/v1/tasks/{own_task.id}/comments/",
            {"comment": "Çalışmaya başlandı."},
            format="json",
        )
        self.assertEqual(comment_res.status_code, status.HTTP_201_CREATED)
        self.assertEqual(TaskComment.objects.filter(task=own_task).count(), 1)

        # Cannot comment on another user's task
        other_comment_res = self.client.post(
            f"/api/v1/tasks/{other_task.id}/comments/",
            {"comment": "Yetkisiz yorum"},
            format="json",
        )
        self.assertEqual(other_comment_res.status_code, status.HTTP_404_NOT_FOUND)

    def test_institution_user_can_create_and_manage_only_self_tasks(self):
        other_task = self.create_task(assigned_to=self.personnel)
        self.client.force_authenticate(user=self.viewer)

        # Cannot assign a task to someone else
        assign_other_res = self.client.post(
            "/api/v1/tasks/",
            {"title": "Başkasına görev", "assigned_to": self.personnel.pk},
            format="json",
        )
        self.assertEqual(assign_other_res.status_code, status.HTTP_400_BAD_REQUEST)

        # Can create a self-assigned task
        create_res = self.client.post(
            "/api/v1/tasks/", {"title": "Kendi iş takibim"}, format="json"
        )
        self.assertEqual(create_res.status_code, status.HTTP_201_CREATED)
        self.assertEqual(create_res.data["assigned_to"], self.viewer.pk)

        # Only sees own tasks in list (not other_task)
        list_res = self.client.get("/api/v1/tasks/")
        self.assertEqual(list_res.status_code, status.HTTP_200_OK)
        task_ids = {item["id"] for item in list_res.data["results"]}
        self.assertIn(create_res.data["id"], task_ids)
        self.assertNotIn(other_task.id, task_ids)

        # Cannot comment on someone else's task
        comment_res = self.client.post(
            f"/api/v1/tasks/{other_task.id}/comments/",
            {"comment": "İzinsiz yorum"},
            format="json",
        )
        self.assertEqual(comment_res.status_code, status.HTTP_404_NOT_FOUND)

    def test_assignees_endpoint_returns_active_institution_users(self):
        response = self.client.get("/api/v1/tasks/assignees/")
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        returned_ids = {item["id"] for item in response.data}
        self.assertIn(self.personnel.pk, returned_ids)
        self.assertNotIn(self.outsider.pk, returned_ids)

        superuser = User.objects.create_superuser(
            username="assignee-superuser",
            password="Str0ng-password!",
            institution=self.institution,
        )
        self.client.force_authenticate(user=superuser)
        admin_res = self.client.get("/api/v1/tasks/assignees/")
        self.assertEqual(admin_res.status_code, status.HTTP_200_OK)
        admin_ids = {item["id"] for item in admin_res.data}
        self.assertIn(self.personnel.pk, admin_ids)
        self.assertNotIn(self.outsider.pk, admin_ids)

    def test_system_admin_can_create_task_without_explicit_institution(self):
        superuser = User.objects.create_superuser(
            username="task-superuser",
            password="Str0ng-password!",
            institution=self.institution,
        )
        self.client.force_authenticate(user=superuser)

        response = self.client.post(
            "/api/v1/tasks/",
            {
                "title": "Sistem yöneticisi görevi",
                "description": "Kurum otomatik atanmalı",
                "assigned_to": self.personnel.pk,
                "priority": "medium",
                "status": "pending",
            },
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(response.data["institution"], self.institution.pk)

    def test_task_progress_updates_and_manager_replies_send_notifications(self):
        task = self.create_task(
            title="Saha Denetim Raporu",
            assigned_to=self.personnel,
            created_by=self.manager,
        )
        Notification.objects.all().delete()

        # Assignee posts progress update (%25) -> updates task progress, status, and notifies manager
        self.client.force_authenticate(user=self.personnel)
        progress_res = self.client.post(
            f"/api/v1/tasks/{task.id}/comments/",
            {
                "comment": "Müdürüm işe başladım, yaklaşık %25 tamamlandı.",
                "progress_percent": 25,
            },
            format="json",
        )
        self.assertEqual(progress_res.status_code, status.HTTP_201_CREATED)
        self.assertEqual(progress_res.data["progress_percent"], 25)

        task.refresh_from_db()
        self.assertEqual(task.progress_percent, 25)
        self.assertEqual(task.status, "in_progress")
        self.assertTrue(
            Notification.objects.filter(
                recipient=self.manager,
                title="Görev İlerlemesi (%25)",
            ).exists()
        )

        # Manager replies to that comment -> sets parent_summary and notifies assignee
        self.client.force_authenticate(user=self.manager)
        reply_res = self.client.post(
            f"/api/v1/tasks/{task.id}/comments/",
            {
                "comment": "Tamam devam et teşekkürler, bugün bitirelim.",
                "parent": progress_res.data["id"],
            },
            format="json",
        )
        self.assertEqual(reply_res.status_code, status.HTTP_201_CREATED)
        self.assertEqual(reply_res.data["parent"], progress_res.data["id"])
        self.assertIsNotNone(reply_res.data["parent_summary"])
        self.assertTrue(
            Notification.objects.filter(
                recipient=self.personnel,
                title="Görev Yanıtı",
            ).exists()
        )
