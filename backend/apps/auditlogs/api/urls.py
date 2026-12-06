from django.urls import path

from .views import (
    AuditLogExportCSVAPIView,
    AuditLogListAPIView,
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
]
