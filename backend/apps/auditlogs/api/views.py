import csv
from datetime import datetime

from django.db.models import Count, Max, Min, Q
from django.http import HttpResponse
from django.utils import timezone
from rest_framework import generics
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.accounts.models import User
from apps.accounts.rbac import CanManageUsers, IsApplicationUser, get_application_role, is_system_admin
from apps.auditlogs.models import AuditLog
from .serializers import AuditLogSerializer

ACTION_LABELS = {
    "create": "Oluşturma",
    "update": "Güncelleme",
    "delete": "Silme",
    "login": "Giriş",
    "logout": "Çıkış",
}


def _filter_audit_queryset(request):
    qs = AuditLog.objects.select_related("user", "institution").all()
    actor = request.user

    if is_system_admin(actor):
        inst_id = request.query_params.get("institution")
        if inst_id and inst_id.isdigit():
            qs = qs.filter(institution_id=int(inst_id))
    else:
        qs = qs.filter(institution_id=actor.institution_id)

    user_id = request.query_params.get("user")
    if user_id and user_id.isdigit():
        qs = qs.filter(user_id=int(user_id))

    action = request.query_params.get("action")
    if action:
        qs = qs.filter(action=action)

    model_name = request.query_params.get("model_name")
    if model_name:
        qs = qs.filter(model_name=model_name)

    date_from = request.query_params.get("date_from")
    if date_from:
        qs = qs.filter(created_at__date__gte=date_from)

    date_to = request.query_params.get("date_to")
    if date_to:
        qs = qs.filter(created_at__date__lte=date_to)

    ip_address = (request.query_params.get("ip_address") or "").strip()
    if ip_address:
        qs = qs.filter(ip_address__icontains=ip_address)

    search = (request.query_params.get("search") or "").strip()
    if search:
        qs = qs.filter(
            Q(description__icontains=search)
            | Q(object_repr__icontains=search)
            | Q(model_name__icontains=search)
            | Q(user__username__icontains=search)
            | Q(user__first_name__icontains=search)
            | Q(user__last_name__icontains=search)
            | Q(ip_address__icontains=search)
        )

    return qs


class AuditLogListAPIView(generics.ListAPIView):
    permission_classes = [IsApplicationUser, CanManageUsers]
    serializer_class = AuditLogSerializer

    def get_queryset(self):
        return _filter_audit_queryset(self.request)


class AuditLogExportCSVAPIView(APIView):
    permission_classes = [IsApplicationUser, CanManageUsers]

    def get(self, request):
        logs = _filter_audit_queryset(request)[:5000]
        response = HttpResponse(content_type="text/csv; charset=utf-8")
        response["Content-Disposition"] = 'attachment; filename="denetim-kayitlari.csv"'
        response.write("\ufeff")

        writer = csv.writer(response, delimiter=";")
        writer.writerow(
            [
                "Tarih / Saat",
                "Kullanıcı",
                "E-posta / Kullanıcı Adı",
                "Kurum",
                "İşlem",
                "Modül",
                "Kayıt",
                "Açıklama",
                "IP Adresi",
            ]
        )
        for log in logs:
            local_dt = timezone.localtime(log.created_at).strftime("%d.%m.%Y %H:%M:%S")
            user_name = (
                (log.user.get_full_name() or log.user.username)
                if log.user
                else "Sistem"
            )
            writer.writerow(
                [
                    local_dt,
                    user_name,
                    log.user.username if log.user else "",
                    log.institution.name if log.institution else "",
                    ACTION_LABELS.get(log.action, log.action),
                    log.model_name,
                    log.object_repr,
                    log.description or "",
                    log.ip_address or "",
                ]
            )
        return response


class UserActivitySummaryAPIView(APIView):
    permission_classes = [IsApplicationUser, CanManageUsers]

    def get(self, request):
        actor = request.user
        users_qs = User.objects.select_related("institution").prefetch_related("groups")

        if is_system_admin(actor):
            inst_id = request.query_params.get("institution")
            if inst_id and inst_id.isdigit():
                users_qs = users_qs.filter(institution_id=int(inst_id))
        else:
            users_qs = users_qs.filter(institution_id=actor.institution_id)

        logs_qs = AuditLog.objects.filter(user__isnull=False)
        if not is_system_admin(actor):
            logs_qs = logs_qs.filter(institution_id=actor.institution_id)
        else:
            inst_id = request.query_params.get("institution")
            if inst_id and inst_id.isdigit():
                logs_qs = logs_qs.filter(institution_id=int(inst_id))

        date_from = request.query_params.get("date_from")
        date_to = request.query_params.get("date_to")
        if date_from:
            logs_qs = logs_qs.filter(created_at__date__gte=date_from)
        if date_to:
            logs_qs = logs_qs.filter(created_at__date__lte=date_to)

        stats_by_user = {
            row["user_id"]: row
            for row in logs_qs.values("user_id").annotate(
                first_activity=Min("created_at"),
                last_activity=Max("created_at"),
                total_actions=Count("id"),
                login_count=Count("id", filter=Q(action="login")),
            )
        }

        ips_by_user: dict[int, list[str]] = {}
        for uid, ip in (
            logs_qs.exclude(ip_address__isnull=True)
            .values_list("user_id", "ip_address")
            .distinct()
        ):
            ips_by_user.setdefault(uid, []).append(ip)

        results = []
        for user in users_qs.order_by("first_name", "last_name", "username"):
            stat = stats_by_user.get(user.pk)
            results.append(
                {
                    "user_id": user.pk,
                    "user_name": user.get_full_name() or user.username,
                    "username": user.username,
                    "role": get_application_role(user) or "",
                    "institution_name": user.institution.name if user.institution else "",
                    "last_seen_at": user.last_seen_at,
                    "first_activity": stat["first_activity"] if stat else None,
                    "last_activity": stat["last_activity"] if stat else None,
                    "total_actions": stat["total_actions"] if stat else 0,
                    "login_count": stat["login_count"] if stat else 0,
                    "ip_addresses": ips_by_user.get(user.pk, []),
                }
            )

        results.sort(
            key=lambda item: (
                item["last_activity"]
                or item["last_seen_at"]
                or datetime.min.replace(tzinfo=timezone.get_current_timezone())
            ),
            reverse=True,
        )
        return Response({"results": results})
