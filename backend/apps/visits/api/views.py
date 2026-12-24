from rest_framework import filters, viewsets
from rest_framework.decorators import action
from rest_framework.permissions import SAFE_METHODS

from apps.accounts.models import User
from apps.accounts.rbac import (
    CanManageVisits,
    IsApplicationUser,
    is_system_admin,
    scope_to_institution,
)
from apps.auditlogs.exporters import build_tabular_export_response
from apps.notifications.models import Notification
from apps.notifications.push import send_web_push_to_users
from apps.visits.api.serializers import VisitSerializer
from apps.visits.models import Visit


class VisitViewSet(viewsets.ModelViewSet):
    serializer_class = VisitSerializer
    queryset = Visit.objects.select_related("institution", "created_by", "contact").all()
    filter_backends = [filters.SearchFilter, filters.OrderingFilter]
    search_fields = [
        "visitor_name",
        "visitor_title",
        "phone",
        "location",
        "purpose",
        "notes",
    ]
    ordering_fields = ["visit_date", "visit_time", "status", "visitor_name", "created_at"]
    ordering = ["visit_date", "visit_time", "-created_at"]

    def get_permissions(self):
        permissions = [IsApplicationUser()]
        if self.request.method not in SAFE_METHODS:
            permissions.append(CanManageVisits())
        return permissions

    def get_queryset(self):
        queryset = scope_to_institution(
            super().get_queryset(),
            self.request.user,
            "institution_id",
        )
        direction = self.request.query_params.get("direction")
        if direction in {Visit.DIRECTION_INCOMING, Visit.DIRECTION_OUTGOING}:
            queryset = queryset.filter(direction=direction)

        status_param = self.request.query_params.get("status")
        if status_param in {
            Visit.STATUS_PLANNED,
            Visit.STATUS_COMPLETED,
            Visit.STATUS_CANCELLED,
        }:
            queryset = queryset.filter(status=status_param)
            if status_param == Visit.STATUS_COMPLETED and not self.request.query_params.get("ordering"):
                queryset = queryset.order_by("-visit_date", "-visit_time")

        visit_date = self.request.query_params.get("visit_date")
        if visit_date:
            queryset = queryset.filter(visit_date=visit_date)

        return queryset

    def perform_create(self, serializer):
        if is_system_admin(self.request.user):
            visit = serializer.save(
                created_by=self.request.user,
                institution=self.request.user.institution,
            )
        else:
            visit = serializer.save(
                created_by=self.request.user,
                institution=self.request.user.institution,
            )
        if visit.institution_id:
            recipients = list(
                User.objects.filter(
                    institution_id=visit.institution_id,
                    is_active=True,
                )
            )
            if recipients:
                label = (
                    "Yeni Gelen Misafir"
                    if visit.direction == Visit.DIRECTION_INCOMING
                    else "Yeni Ziyaret Planlandı"
                )
                time_part = (
                    f" {visit.visit_time.strftime('%H:%M')}"
                    if visit.visit_time
                    else ""
                )
                msg = f"{visit.visitor_name} ({visit.visit_date.strftime('%d.%m.%Y')}{time_part})"
                Notification.objects.bulk_create(
                    [
                        Notification(
                            recipient=recipient,
                            institution=visit.institution,
                            title=label,
                            message=msg,
                            link="/visits",
                        )
                        for recipient in recipients
                    ]
                )
                send_web_push_to_users(
                    [recipient.id for recipient in recipients],
                    title=label,
                    body=msg,
                    url="/visits",
                )

    @action(
        detail=False,
        methods=["get"],
        url_path="export",
        permission_classes=[IsApplicationUser, CanManageVisits],
    )
    def export(self, request):
        visits = self.filter_queryset(self.get_queryset())
        headers = [
            "Tür",
            "Kişi / Kurum",
            "Ünvan / Birim",
            "Telefon",
            "Kişi Sayısı",
            "Tarih",
            "Saat",
            "Yer",
            "Konu",
            "Durum",
        ]
        rows = [
            [
                v.get_direction_display(),
                v.visitor_name,
                v.visitor_title or "",
                v.phone or "",
                v.guest_count,
                v.visit_date.strftime("%d.%m.%Y"),
                v.visit_time.strftime("%H:%M") if v.visit_time else "",
                v.location or "",
                v.purpose or "",
                v.get_status_display(),
            ]
            for v in visits
        ]
        return build_tabular_export_response(
            request,
            filename_stem="ziyaret_misafir",
            sheet_title="Ziyaret ve Misafirler",
            headers=headers,
            rows=rows,
        )
