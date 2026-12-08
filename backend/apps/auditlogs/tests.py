import io
import zipfile

from django.contrib.auth import get_user_model
from rest_framework import status
from rest_framework.test import APITestCase
from rest_framework_simplejwt.tokens import RefreshToken

from apps.accounts.rbac import (
    INSTITUTION_ADMIN,
    SYSTEM_ADMIN,
    VIEWER,
    assign_application_role,
)
from apps.auditlogs.models import AuditLog
from apps.institutions.models import Institution
from apps.tasks.models import Task

User = get_user_model()


class AuditLogApiTests(APITestCase):
    def setUp(self):
        self.inst_a = Institution.objects.create(name="Kurum A")
        self.inst_b = Institution.objects.create(name="Kurum B")

        self.sys_admin = User.objects.create_superuser(
            username="sys@protokol360.local",
            email="sys@protokol360.local",
            password="Str0ng-password!",
        )
        assign_application_role(self.sys_admin, SYSTEM_ADMIN)

        self.admin_a = User.objects.create_user(
            username="admina@kuruma.gov.tr",
            email="admina@kuruma.gov.tr",
            password="Str0ng-password!",
            institution=self.inst_a,
        )
        assign_application_role(self.admin_a, INSTITUTION_ADMIN)

        self.admin_b = User.objects.create_user(
            username="adminb@kurumb.gov.tr",
            email="adminb@kurumb.gov.tr",
            password="Str0ng-password!",
            institution=self.inst_b,
        )
        assign_application_role(self.admin_b, INSTITUTION_ADMIN)

        self.viewer_a = User.objects.create_user(
            username="viewera@kuruma.gov.tr",
            email="viewera@kuruma.gov.tr",
            password="Str0ng-password!",
            institution=self.inst_a,
        )
        assign_application_role(self.viewer_a, VIEWER)

    def test_jwt_request_records_audit_log_and_last_seen_and_scopes_by_institution(self):
        token_a = str(RefreshToken.for_user(self.admin_a).access_token)
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {token_a}")

        create_task = self.client.post(
            "/api/v1/tasks/",
            {
                "title": "Denetim görevi",
                "priority": "medium",
                "status": "pending",
            },
            format="json",
            REMOTE_ADDR="10.20.30.40",
        )
        self.assertEqual(create_task.status_code, status.HTTP_201_CREATED)

        self.admin_a.refresh_from_db()
        self.assertIsNotNone(self.admin_a.last_seen_at)

        task_log = AuditLog.objects.filter(
            model_name="Görev", action="create", user=self.admin_a
        ).first()
        self.assertIsNotNone(task_log)
        self.assertEqual(task_log.institution_id, self.inst_a.pk)
        self.assertEqual(task_log.ip_address, "10.20.30.40")

        # Create a log for Institution B
        AuditLog.objects.create(
            user=self.admin_b,
            institution=self.inst_b,
            action="create",
            model_name="Görev",
            object_id="999",
            object_repr="Gizli B Görevi",
            description="Kurum B işlemi",
            ip_address="192.168.1.99",
        )

        # Institution A admin sees only Kurum A logs
        list_a = self.client.get("/api/v1/auditlogs/")
        self.assertEqual(list_a.status_code, status.HTTP_200_OK)
        inst_ids = {item["institution"] for item in list_a.data["results"]}
        self.assertEqual(inst_ids, {self.inst_a.pk})

        # Activity summary includes Kurum A user with IP and total_actions >= 1
        summary_a = self.client.get("/api/v1/auditlogs/activity-summary/")
        self.assertEqual(summary_a.status_code, status.HTTP_200_OK)
        user_ids = {row["user_id"] for row in summary_a.data["results"]}
        self.assertIn(self.admin_a.pk, user_ids)
        self.assertNotIn(self.admin_b.pk, user_ids)

        # CSV and XLSX export succeed
        csv_res = self.client.get("/api/v1/auditlogs/export/")
        self.assertEqual(csv_res.status_code, status.HTTP_200_OK)
        self.assertIn("text/csv", csv_res["Content-Type"])
        self.assertIn("10.20.30.40", csv_res.content.decode("utf-8"))

        xlsx_res = self.client.get("/api/v1/auditlogs/export/?export_format=xlsx")
        self.assertEqual(xlsx_res.status_code, status.HTTP_200_OK)
        self.assertIn("spreadsheetml", xlsx_res["Content-Type"])
        with zipfile.ZipFile(io.BytesIO(xlsx_res.content)) as zf:
            self.assertIn("xl/worksheets/sheet1.xml", zf.namelist())
            self.assertIn("10.20.30.40", zf.read("xl/worksheets/sheet1.xml").decode("utf-8"))

        # Viewer sees ONLY their own audit logs, activity summary, and operational scope
        self.client.credentials()
        self.client.force_authenticate(user=self.viewer_a)
        AuditLog.objects.create(
            user=self.viewer_a,
            institution=self.inst_a,
            action="login",
            model_name="Oturum",
            object_id=str(self.viewer_a.pk),
            object_repr=self.viewer_a.username,
            description="Viewer girişi",
            ip_address="10.0.0.5",
        )
        viewer_logs = self.client.get("/api/v1/auditlogs/")
        self.assertEqual(viewer_logs.status_code, status.HTTP_200_OK)
        viewer_log_users = {item["user"] for item in viewer_logs.data["results"]}
        self.assertEqual(viewer_log_users, {self.viewer_a.pk})

        viewer_summary = self.client.get("/api/v1/auditlogs/activity-summary/")
        self.assertEqual(viewer_summary.status_code, status.HTTP_200_OK)
        self.assertEqual(
            [row["user_id"] for row in viewer_summary.data["results"]],
            [self.viewer_a.pk],
        )

        viewer_op = self.client.get("/api/v1/auditlogs/operational-report/")
        self.assertEqual(viewer_op.status_code, status.HTTP_200_OK)
        self.assertEqual(viewer_op.data["scope"], "personal")
        self.assertEqual(viewer_op.data["tasks"]["total"], 0)

        # System admin sees both institutions
        self.client.force_authenticate(user=self.sys_admin)
        list_sys = self.client.get("/api/v1/auditlogs/")
        self.assertEqual(list_sys.status_code, status.HTTP_200_OK)
        sys_insts = {item["institution"] for item in list_sys.data["results"]}
        self.assertIn(self.inst_a.pk, sys_insts)
        self.assertIn(self.inst_b.pk, sys_insts)

    def test_tabular_export_truncates_rows_above_max_limit(self):
        from rest_framework.test import APIRequestFactory
        from rest_framework.request import Request
        from apps.auditlogs.exporters import build_tabular_export_response

        factory = APIRequestFactory()
        drf_req = Request(factory.get("/api/v1/auditlogs/export/?export_format=csv"))
        response = build_tabular_export_response(
            drf_req,
            filename_stem="test",
            sheet_title="Test",
            headers=["Col1"],
            rows=[["r1"], ["r2"], ["r3"]],
            max_rows=2,
        )
        self.assertEqual(response["X-Export-Truncated"], "true")
        self.assertEqual(response["X-Export-Total-Rows"], "3")
        self.assertEqual(response["X-Export-Limit"], "2")
        content = response.content.decode("utf-8")
        self.assertIn("r1", content)
        self.assertIn("r2", content)
        self.assertNotIn("r3", content)
