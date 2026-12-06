from django.urls import path

from .views import (
    AuditLogExportCSVAPIView,
    AuditLogListAPIView,
    OperationalReportAPIView,
    OperationalScheduleExportCSVAPIView,
    UserActivitySummaryAPIView,
)

urlpatterns = [
    path("", AuditLogListAPIView.as_view(), name="auditlog-list"),
    path("export/", AuditLogExportCSVAPIView.as_view(), name="auditlog-export"),
    path(
        "activity-summary/",
        UserActivitySummaryAPIView.as_view(),
        name="auditlog-activity-summary",
    ),
    path(
        "operational-report/",
        OperationalReportAPIView.as_view(),
        name="auditlog-operational-report",
    ),
    path(
        "operational-report/export/",
        OperationalScheduleExportCSVAPIView.as_view(),
        name="auditlog-operational-report-export",
    ),
]
