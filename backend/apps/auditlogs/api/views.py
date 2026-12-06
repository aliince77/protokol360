import csv
from datetime import datetime

from django.db.models import Count, Max, Min, Q
from django.http import HttpResponse
from django.utils import timezone
from rest_framework import generics
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.accounts.models import User
from apps.accounts.rbac import (
    INSTITUTION_ADMIN,
    IsApplicationUser,
    get_application_role,
    is_system_admin,
)
from apps.auditlogs.exporters import build_xlsx_bytes
from apps.auditlogs.models import AuditLog
from apps.calls.models import CallLog
from apps.meetings.models import Meeting
from apps.official_notes.models import OfficialNote
from apps.tasks.models import Task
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
    role = get_application_role(actor)

    if is_system_admin(actor):
        inst_id = request.query_params.get("institution")
        if inst_id and inst_id.isdigit():
            qs = qs.filter(institution_id=int(inst_id))
    elif role == INSTITUTION_ADMIN:
        qs = qs.filter(institution_id=actor.institution_id)
    else:
        qs = qs.filter(institution_id=actor.institution_id, user_id=actor.pk)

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
    permission_classes = [IsApplicationUser]
    serializer_class = AuditLogSerializer

    def get_queryset(self):
        return _filter_audit_queryset(self.request)


def _build_tabular_export_response(
    request,
    *,
    filename_stem: str,
    sheet_title: str,
    headers: list[str],
    rows: list[list[str]],
) -> HttpResponse:
    export_format = (request.query_params.get("export_format") or "csv").lower()
    if export_format == "xlsx":
        xlsx_bytes = build_xlsx_bytes(sheet_title, headers, rows)
        response = HttpResponse(
            xlsx_bytes,
            content_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        )
        response["Content-Disposition"] = f'attachment; filename="{filename_stem}.xlsx"'
        return response

    response = HttpResponse(content_type="text/csv; charset=utf-8")
    response["Content-Disposition"] = f'attachment; filename="{filename_stem}.csv"'
    response.write("\ufeff")
    writer = csv.writer(response, delimiter=";")
    writer.writerow(headers)
    for row in rows:
        writer.writerow(row)
    return response


class AuditLogExportCSVAPIView(APIView):
    permission_classes = [IsApplicationUser]

    def get(self, request):
        logs = _filter_audit_queryset(request)[:5000]
        headers = [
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
        rows = []
        for log in logs:
            local_dt = timezone.localtime(log.created_at).strftime("%d.%m.%Y %H:%M:%S")
            user_name = (
                (log.user.get_full_name() or log.user.username)
                if log.user
                else "Sistem"
            )
            rows.append(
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
        return _build_tabular_export_response(
            request,
            filename_stem="denetim-kayitlari",
            sheet_title="Denetim Kayıtları",
            headers=headers,
            rows=rows,
        )


class UserActivitySummaryAPIView(APIView):
    permission_classes = [IsApplicationUser]

    def get(self, request):
        actor = request.user
        role = get_application_role(actor)
        users_qs = User.objects.select_related("institution").prefetch_related("groups")

        if is_system_admin(actor):
            inst_id = request.query_params.get("institution")
            if inst_id and inst_id.isdigit():
                users_qs = users_qs.filter(institution_id=int(inst_id))
        elif role == INSTITUTION_ADMIN:
            users_qs = users_qs.filter(institution_id=actor.institution_id)
        else:
            users_qs = users_qs.filter(pk=actor.pk)

        logs_qs = AuditLog.objects.filter(user__isnull=False)
        if is_system_admin(actor):
            inst_id = request.query_params.get("institution")
            if inst_id and inst_id.isdigit():
                logs_qs = logs_qs.filter(institution_id=int(inst_id))
        elif role == INSTITUTION_ADMIN:
            logs_qs = logs_qs.filter(institution_id=actor.institution_id)
        else:
            logs_qs = logs_qs.filter(institution_id=actor.institution_id, user_id=actor.pk)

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


def _build_operational_report_data(request):
    actor = request.user
    role = get_application_role(actor)
    is_sys_admin = is_system_admin(actor)
    is_inst_admin = role == INSTITUTION_ADMIN
    is_manager = is_sys_admin or is_inst_admin

    meetings_qs = Meeting.objects.all()
    tasks_qs = Task.objects.select_related("assigned_to").all()
    notes_qs = OfficialNote.objects.select_related("created_by").all()
    calls_qs = CallLog.objects.all()

    if is_sys_admin:
        inst_id = request.query_params.get("institution")
        if inst_id and inst_id.isdigit():
            iid = int(inst_id)
            meetings_qs = meetings_qs.filter(institution_id=iid)
            tasks_qs = tasks_qs.filter(institution_id=iid)
            notes_qs = notes_qs.filter(institution_id=iid)
            calls_qs = calls_qs.filter(contact__owner_institution_id=iid)
    else:
        iid = actor.institution_id
        meetings_qs = meetings_qs.filter(institution_id=iid)
        tasks_qs = tasks_qs.filter(institution_id=iid)
        notes_qs = notes_qs.filter(institution_id=iid)
        calls_qs = calls_qs.filter(contact__owner_institution_id=iid)
        if not is_inst_admin:
            tasks_qs = tasks_qs.filter(Q(assigned_to=actor) | Q(created_by=actor))
            notes_qs = notes_qs.filter(created_by=actor)
            calls_qs = calls_qs.filter(created_by=actor)

    date_from = request.query_params.get("date_from")
    date_to = request.query_params.get("date_to")
    if date_from:
        meetings_qs = meetings_qs.filter(meeting_date__gte=date_from)
        tasks_qs = tasks_qs.filter(
            Q(due_date__isnull=False, due_date__gte=date_from)
            | Q(due_date__isnull=True, created_at__date__gte=date_from)
        )
        notes_qs = notes_qs.filter(
            Q(remind_at__isnull=False, remind_at__date__gte=date_from)
            | Q(remind_at__isnull=True, created_at__date__gte=date_from)
        )
        calls_qs = calls_qs.filter(created_at__date__gte=date_from)
    if date_to:
        meetings_qs = meetings_qs.filter(meeting_date__lte=date_to)
        tasks_qs = tasks_qs.filter(
            Q(due_date__isnull=False, due_date__lte=date_to)
            | Q(due_date__isnull=True, created_at__date__lte=date_to)
        )
        notes_qs = notes_qs.filter(
            Q(remind_at__isnull=False, remind_at__date__lte=date_to)
            | Q(remind_at__isnull=True, created_at__date__lte=date_to)
        )
        calls_qs = calls_qs.filter(created_at__date__lte=date_to)

    today = timezone.localdate()

    meeting_status_labels = {
        "planned": "Planlandı",
        "in_progress": "Devam Ediyor",
        "completed": "Tamamlandı",
        "cancelled": "İptal Edildi",
    }
    task_status_labels = {
        "pending": "Beklemede",
        "in_progress": "Devam Ediyor",
        "completed": "Tamamlandı",
        "cancelled": "İptal Edildi",
    }

    schedule_items = []
    for m in meetings_qs.order_by("meeting_date", "start_time")[:150]:
        local_start = timezone.localtime(m.start_time)
        schedule_items.append(
            {
                "id": f"meeting-{m.id}",
                "type": "event" if m.entry_type == "event" else "meeting",
                "type_label": "Etkinlik" if m.entry_type == "event" else "Toplantı",
                "date": m.meeting_date.isoformat(),
                "time": local_start.strftime("%H:%M"),
                "title": m.title,
                "status": m.status,
                "status_label": meeting_status_labels.get(m.status, m.status),
                "detail": m.location or "—",
            }
        )

    for t in tasks_qs.filter(due_date__isnull=False).order_by("due_date", "-created_at")[:150]:
        assignee = "Atanmamış"
        if t.assigned_to:
            full = f"{t.assigned_to.first_name} {t.assigned_to.last_name}".strip()
            assignee = full or t.assigned_to.username
        schedule_items.append(
            {
                "id": f"task-{t.id}",
                "type": "task",
                "type_label": "Görev",
                "date": t.due_date.isoformat(),
                "time": "",
                "title": t.title,
                "status": t.status,
                "status_label": task_status_labels.get(t.status, t.status),
                "detail": assignee,
            }
        )

    for n in notes_qs.filter(remind_at__isnull=False).order_by("remind_at")[:150]:
        local_remind = timezone.localtime(n.remind_at)
        creator = "Sistem"
        if n.created_by:
            full = f"{n.created_by.first_name} {n.created_by.last_name}".strip()
            creator = full or n.created_by.username
        schedule_items.append(
            {
                "id": f"note-{n.id}",
                "type": "note",
                "type_label": "Not / Hatırlatma",
                "date": local_remind.date().isoformat(),
                "time": local_remind.strftime("%H:%M"),
                "title": n.title,
                "status": "resolved" if n.is_resolved else "pending",
                "status_label": "Kapatıldı" if n.is_resolved else "Açık",
                "detail": f"Ekleyen: {creator}",
            }
        )

    schedule_items.sort(key=lambda item: (item["date"], item["time"] or "99:99"))

    task_breakdown = []
    if is_manager:
        grouped = (
            tasks_qs.values(
                "assigned_to_id",
                "assigned_to__first_name",
                "assigned_to__last_name",
                "assigned_to__username",
            )
            .annotate(
                total=Count("id"),
                completed=Count("id", filter=Q(status="completed")),
                in_progress=Count("id", filter=Q(status="in_progress")),
                pending=Count("id", filter=Q(status="pending")),
            )
            .order_by("-total")
        )
        for row in grouped:
            if row["assigned_to_id"] is None:
                name = "Atanmamış"
            else:
                full = f"{row['assigned_to__first_name'] or ''} {row['assigned_to__last_name'] or ''}".strip()
                name = full or row["assigned_to__username"] or "Kullanıcı"
            task_breakdown.append(
                {
                    "user_name": name,
                    "total": row["total"],
                    "completed": row["completed"],
                    "in_progress": row["in_progress"],
                    "pending": row["pending"],
                }
            )

    return {
        "scope": "system" if is_sys_admin else ("institution" if is_inst_admin else "personal"),
        "meetings": {
            "total": meetings_qs.count(),
            "meetings_count": meetings_qs.filter(entry_type="meeting").count(),
            "events_count": meetings_qs.filter(entry_type="event").count(),
            "planned": meetings_qs.filter(status="planned").count(),
            "completed": meetings_qs.filter(status="completed").count(),
            "cancelled": meetings_qs.filter(status="cancelled").count(),
        },
        "tasks": {
            "total": tasks_qs.count(),
            "pending": tasks_qs.filter(status="pending").count(),
            "in_progress": tasks_qs.filter(status="in_progress").count(),
            "completed": tasks_qs.filter(status="completed").count(),
            "cancelled": tasks_qs.filter(status="cancelled").count(),
            "overdue": tasks_qs.filter(
                status__in=["pending", "in_progress"],
                due_date__lt=today,
            ).count(),
        },
        "notes": {
            "total": notes_qs.count(),
            "open": notes_qs.filter(is_resolved=False).count(),
            "resolved": notes_qs.filter(is_resolved=True).count(),
            "urgent": notes_qs.filter(is_resolved=False, priority="urgent").count(),
        },
        "calls": {
            "total": calls_qs.count(),
            "incoming": calls_qs.filter(call_type="incoming").count(),
            "outgoing": calls_qs.filter(call_type="outgoing").count(),
            "callback": calls_qs.filter(status="callback").count(),
            "completed": calls_qs.filter(status="completed").count(),
        },
        "task_breakdown": task_breakdown,
        "schedule_items": schedule_items,
    }


class OperationalReportAPIView(APIView):
    permission_classes = [IsApplicationUser]

    def get(self, request):
        return Response(_build_operational_report_data(request))


class OperationalScheduleExportCSVAPIView(APIView):
    permission_classes = [IsApplicationUser]

    def get(self, request):
        data = _build_operational_report_data(request)
        headers = ["Tarih", "Saat", "Tür", "Başlık", "Durum", "Detay / Sorumlu"]
        rows = []
        for item in data["schedule_items"]:
            date_parts = item["date"].split("-")
            formatted_date = (
                f"{date_parts[2]}.{date_parts[1]}.{date_parts[0]}"
                if len(date_parts) == 3
                else item["date"]
            )
            rows.append(
                [
                    formatted_date,
                    item["time"] or "—",
                    item["type_label"],
                    item["title"],
                    item["status_label"],
                    item["detail"],
                ]
            )
        return _build_tabular_export_response(
            request,
            filename_stem="program-raporu",
            sheet_title="Program Raporu",
            headers=headers,
            rows=rows,
        )
