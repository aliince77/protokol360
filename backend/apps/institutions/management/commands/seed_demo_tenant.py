from datetime import time, timedelta

from django.core.management.base import BaseCommand
from django.db import transaction
from django.utils import timezone

from apps.accounts.models import User
from apps.accounts.rbac import (
    INSTITUTION_ADMIN,
    INSTITUTION_SYSTEM_ADMIN,
    PERSONNEL,
    PRIVATE_SECRETARY,
    VIEWER,
    assign_application_role,
)
from apps.agendas.models import AgendaItem
from apps.calls.models import CallLog
from apps.chat.models import ChatMessage
from apps.contacts.models import Contact, ContactCategory
from apps.institutions.models import Institution
from apps.meetings.models import Meeting, MeetingParticipant
from apps.notifications.models import Notification
from apps.official_notes.models import OfficialNote
from apps.tasks.models import Task
from apps.visits.models import Visit


class Command(BaseCommand):
    help = (
        "Seeds a realistic synthetic demo tenant (Northstar Business Solutions) "
        "for Upwork / portfolio screenshots."
    )

    def add_arguments(self, parser):
        parser.add_argument(
            "--password",
            default="Northstar2026!",
            help="Password for all seeded demo users (default: Northstar2026!).",
        )
        parser.add_argument(
            "--reset",
            action="store_true",
            help="Delete existing Northstar demo operational records and re-seed fresh dates.",
        )

    @transaction.atomic
    def handle(self, *args, **options):
        password = options["password"]
        reset = options["reset"]
        now = timezone.localtime(timezone.now())
        today = now.date()

        institution, created = Institution.objects.get_or_create(
            name="Northstar Business Solutions",
            defaults={
                "short_name": "Northstar",
                "institution_type": "company",
                "phone": "+1 415 555 0140",
                "landline_1": "+1 415 555 0141",
                "email": "operations@northstar-demo.local",
                "website": "https://northstar-demo.local",
                "address": "450 Mission Street, Suite 1800, San Francisco, CA",
                "allow_public_reference": False,
                "is_active": True,
            },
        )

        if reset and not created:
            Notification.objects.filter(institution=institution).delete()
            ChatMessage.objects.filter(institution=institution).delete()
            AgendaItem.objects.filter(owner_institution=institution).delete()
            OfficialNote.objects.filter(institution=institution).delete()
            Task.objects.filter(institution=institution).delete()
            Visit.objects.filter(institution=institution).delete()
            Meeting.objects.filter(institution=institution).delete()
            CallLog.objects.filter(contact__owner_institution=institution).delete()
            Contact.objects.filter(owner_institution=institution).delete()

        demo_users_spec = [
            {
                "email": "daniel.hart@northstar-demo.local",
                "first_name": "Daniel",
                "last_name": "Hart",
                "title": "Chief Operating Officer",
                "department": "Executive Office",
                "office_location": "Suite 1801",
                "mobile_phone": "+1 415 555 0101",
                "extension_number": "101",
                "role": INSTITUTION_ADMIN,
            },
            {
                "email": "claire.bennett@northstar-demo.local",
                "first_name": "Claire",
                "last_name": "Bennett",
                "title": "Head of Operations",
                "department": "Operations",
                "office_location": "Suite 1804",
                "mobile_phone": "+1 415 555 0102",
                "extension_number": "102",
                "role": INSTITUTION_SYSTEM_ADMIN,
            },
            {
                "email": "marcus.reed@northstar-demo.local",
                "first_name": "Marcus",
                "last_name": "Reed",
                "title": "Executive Assistant",
                "department": "Executive Office",
                "office_location": "Suite 1802",
                "mobile_phone": "+1 415 555 0103",
                "extension_number": "103",
                "role": PRIVATE_SECRETARY,
            },
            {
                "email": "elena.rostova@northstar-demo.local",
                "first_name": "Elena",
                "last_name": "Rostova",
                "title": "Finance Director",
                "department": "Finance",
                "office_location": "Suite 1810",
                "mobile_phone": "+1 415 555 0104",
                "extension_number": "104",
                "role": PRIVATE_SECRETARY,
            },
            {
                "email": "ryan.cole@northstar-demo.local",
                "first_name": "Ryan",
                "last_name": "Cole",
                "title": "Project Coordinator",
                "department": "Delivery",
                "office_location": "Suite 1812",
                "mobile_phone": "+1 415 555 0105",
                "extension_number": "105",
                "role": PERSONNEL,
            },
            {
                "email": "sophia.chen@northstar-demo.local",
                "first_name": "Sophia",
                "last_name": "Chen",
                "title": "Board Observer",
                "department": "Advisory",
                "office_location": "Remote",
                "mobile_phone": "+1 415 555 0106",
                "extension_number": "106",
                "role": VIEWER,
            },
        ]

        users_by_email = {}
        for spec in demo_users_spec:
            user, u_created = User.objects.get_or_create(
                username=spec["email"],
                defaults={
                    "email": spec["email"],
                    "first_name": spec["first_name"],
                    "last_name": spec["last_name"],
                    "title": spec["title"],
                    "department": spec["department"],
                    "office_location": spec["office_location"],
                    "mobile_phone": spec["mobile_phone"],
                    "extension_number": spec["extension_number"],
                    "institution": institution,
                    "is_active": True,
                    "email_otp_enabled": False,
                    "must_change_password": False,
                    "last_seen_at": now,
                },
            )
            if u_created or reset:
                user.institution = institution
                user.first_name = spec["first_name"]
                user.last_name = spec["last_name"]
                user.title = spec["title"]
                user.department = spec["department"]
                user.office_location = spec["office_location"]
                user.mobile_phone = spec["mobile_phone"]
                user.extension_number = spec["extension_number"]
                user.is_active = True
                user.email_otp_enabled = False
                user.must_change_password = False
                user.set_password(password)
                user.save()
            assign_application_role(user, spec["role"])
            users_by_email[spec["email"]] = user

        admin_user = users_by_email["daniel.hart@northstar-demo.local"]
        ops_user = users_by_email["claire.bennett@northstar-demo.local"]
        assistant_user = users_by_email["marcus.reed@northstar-demo.local"]
        finance_user = users_by_email["elena.rostova@northstar-demo.local"]
        staff_user = users_by_email["ryan.cole@northstar-demo.local"]

        if Contact.objects.filter(owner_institution=institution).exists() and not reset:
            self.stdout.write(
                self.style.WARNING(
                    "Northstar Business Solutions demo records already exist. "
                    "Use --reset to recreate them."
                )
            )
            return

        cat_partner, _ = ContactCategory.objects.get_or_create(name="Strategic Partner")
        cat_client, _ = ContactCategory.objects.get_or_create(name="Enterprise Client")
        cat_legal, _ = ContactCategory.objects.get_or_create(name="Legal & Advisory")

        contacts_spec = [
            ("Olivia", "Vance", "VP of Partnerships", "Apex Cloud Corp", "+1 415 555 0201", "olivia@apexcloud-demo.local", cat_partner, True),
            ("Liam", "Mercer", "Managing Partner", "Mercer & Grant LLP", "+1 415 555 0202", "liam@mercerlaw-demo.local", cat_legal, True),
            ("Hannah", "Keller", "Procurement Lead", "Vanguard Logistics", "+1 415 555 0203", "hannah@vanguard-demo.local", cat_client, False),
            ("Noah", "Alvarez", "Chief Financial Officer", "Horizon Retail Group", "+1 415 555 0204", "noah@horizon-demo.local", cat_client, True),
            ("Ava", "Lindqvist", "Regional Director", "Nordic Ventures", "+1 415 555 0205", "ava@nordic-demo.local", cat_partner, False),
            ("Ethan", "Brooks", "Security Auditor", "ShieldCheck Audit", "+1 415 555 0206", "ethan@shieldcheck-demo.local", cat_legal, False),
        ]
        contacts = []
        for fn, ln, title, org, phone, email, cat, fav in contacts_spec:
            contacts.append(
                Contact.objects.create(
                    owner_institution=institution,
                    first_name=fn,
                    last_name=ln,
                    title=title,
                    institution_name=org,
                    mobile_phone=phone,
                    phone=phone,
                    email=email,
                    category=cat,
                    is_favorite=fav,
                    is_active=True,
                )
            )

        CallLog.objects.bulk_create(
            [
                CallLog(contact=contacts[0], created_by=assistant_user, call_type="incoming", status="callback", subject="Q4 Cloud Renewal Terms", note="Requested revised SLA annex before Friday.", callback_at=now + timedelta(hours=2)),
                CallLog(contact=contacts[1], created_by=admin_user, call_type="outgoing", status="completed", subject="MSA Contract Review", note="Confirmed redlines are approved."),
                CallLog(contact=contacts[2], created_by=ops_user, call_type="incoming", status="pending", subject="Warehouse Rollout Schedule", note="Waiting for dock access confirmation."),
                CallLog(contact=contacts[3], created_by=finance_user, call_type="outgoing", status="completed", subject="Invoice Batch #402", note="Payment scheduled for Monday."),
                CallLog(contact=contacts[4], created_by=assistant_user, call_type="incoming", status="callback", subject="Executive Briefing Invite", note="Confirming speaker slot for Summit.", callback_at=now + timedelta(days=1)),
                CallLog(contact=contacts[5], created_by=ops_user, call_type="outgoing", status="completed", subject="SOC2 Evidence Checklist", note="Uploaded final access logs."),
            ]
        )

        def dt_at(day_offset: int, hour: int, minute: int = 0):
            target_date = today + timedelta(days=day_offset)
            naive = timezone.datetime.combine(target_date, time(hour, minute))
            return timezone.make_aware(naive, timezone.get_current_timezone())

        meetings_spec = [
            ("meeting", "Executive Operations Sync", "Boardroom A", "Review weekly KPIs, Q4 milestones, and client onboarding.", 0, 9, 30, 10, 30, "completed"),
            ("meeting", "Apex Cloud Partnership Review", "Conference Room 2", "Finalize enterprise SLA terms and joint roadmap.", 0, 15, 0, 16, 0, "planned"),
            ("event", "Annual Leadership Townhall", "Main Auditorium", "Company-wide Q4 strategy & recognition briefing.", 0, 17, 0, 18, 15, "planned"),
            ("meeting", "Q4 Financial Audit Sign-off", "Finance Suite", "Review audit findings with ShieldCheck & Finance.", 1, 10, 0, 11, 15, "planned"),
            ("meeting", "Vanguard Logistics Kickoff", "Zoom / Hybrid", "Phase 1 integration milestones and stakeholder alignment.", 2, 14, 0, 15, 0, "planned"),
            ("event", "San Francisco Tech Partner Mixer", "Civic Innovation Hub", "Networking reception with regional enterprise partners.", 4, 18, 0, 20, 0, "planned"),
        ]
        meetings = []
        for idx, (etype, title, loc, agenda, d_off, sh, sm, eh, em, st) in enumerate(meetings_spec):
            m = Meeting.objects.create(
                entry_type=etype,
                title=title,
                institution=institution,
                location=loc,
                agenda=agenda,
                meeting_date=today + timedelta(days=d_off),
                start_time=dt_at(d_off, sh, sm),
                end_time=dt_at(d_off, eh, em),
                status=st,
                created_by=admin_user,
            )
            MeetingParticipant.objects.create(
                meeting=m,
                contact=contacts[idx % len(contacts)],
            )
            meetings.append(m)

        Visit.objects.bulk_create(
            [
                Visit(institution=institution, created_by=assistant_user, contact=contacts[0], direction="incoming", visitor_name="Olivia Vance & Product Team", visitor_title="Apex Cloud Corp", phone="+1 415 555 0201", guest_count=3, visit_date=today, visit_time=time(14, 30), location="Executive Lounge", purpose="Pre-meeting briefing & NDA signing", status="planned"),
                Visit(institution=institution, created_by=assistant_user, contact=contacts[1], direction="incoming", visitor_name="Liam Mercer", visitor_title="Mercer & Grant LLP", phone="+1 415 555 0202", guest_count=1, visit_date=today, visit_time=time(11, 0), location="Suite 1801", purpose="Master Services Agreement review", status="completed"),
                Visit(institution=institution, created_by=ops_user, contact=contacts[3], direction="outgoing", visitor_name="Horizon Retail HQ", visitor_title="Noah Alvarez (CFO)", phone="+1 415 555 0204", guest_count=2, visit_date=today + timedelta(days=1), visit_time=time(13, 30), location="Market Street Tower, Floor 12", purpose="Quarterly executive check-in", status="planned"),
                Visit(institution=institution, created_by=assistant_user, contact=contacts[4], direction="incoming", visitor_name="Ava Lindqvist", visitor_title="Nordic Ventures", phone="+1 415 555 0205", guest_count=2, visit_date=today + timedelta(days=2), visit_time=time(10, 30), location="Boardroom A", purpose="EMEA expansion briefing", status="planned"),
                Visit(institution=institution, created_by=admin_user, contact=contacts[2], direction="outgoing", visitor_name="Vanguard Logistics Hub", visitor_title="Hannah Keller", phone="+1 415 555 0203", guest_count=3, visit_date=today + timedelta(days=3), visit_time=time(15, 0), location="Oakland Port Facility", purpose="Site inspection & rollout readiness", status="planned"),
                Visit(institution=institution, created_by=ops_user, contact=contacts[5], direction="incoming", visitor_name="Ethan Brooks", visitor_title="ShieldCheck Audit", phone="+1 415 555 0206", guest_count=1, visit_date=today - timedelta(days=1), visit_time=time(16, 0), location="Compliance Room", purpose="On-site ISO/SOC2 control walkthrough", status="completed"),
            ]
        )

        tasks = [
            Task.objects.create(institution=institution, created_by=admin_user, assigned_to=ops_user, title="Finalize Q4 Enterprise SLA Package", description="Incorporate legal redlines and share final PDF with Apex Cloud.", priority="critical", status="in_progress", due_date=today, progress_percent=75, accepted_at=now - timedelta(days=1), accepted_by=ops_user),
            Task.objects.create(institution=institution, created_by=admin_user, assigned_to=finance_user, title="Approve FY2027 Departmental Budgets", description="Consolidate Engineering, Ops, and G&A forecasts.", priority="high", status="in_progress", due_date=today + timedelta(days=1), progress_percent=50, accepted_at=now - timedelta(hours=6), accepted_by=finance_user),
            Task.objects.create(institution=institution, created_by=ops_user, assigned_to=staff_user, title="Prepare Vanguard Onboarding Checklist", description="Set up tenant credentials, SSO metadata, and training deck.", priority="medium", status="pending", due_date=today + timedelta(days=2), progress_percent=20),
            Task.objects.create(institution=institution, created_by=admin_user, assigned_to=assistant_user, title="Coordinate Board Briefing Materials", description="Compile executive summary slides and attendee list.", priority="high", status="pending", due_date=today, progress_percent=10),
            Task.objects.create(institution=institution, created_by=finance_user, assigned_to=staff_user, title="Archive Q3 Vendor Compliance Certificates", description="Verify W-9 and insurance renewals for active vendors.", priority="low", status="completed", due_date=today - timedelta(days=1), progress_percent=100, accepted_at=now - timedelta(days=3), accepted_by=staff_user),
            Task.objects.create(institution=institution, created_by=ops_user, assigned_to=ops_user, title="Review Disaster Recovery Drill Report", description="Sign off on RTO/RPO metrics from last weekend's test.", priority="medium", status="in_progress", due_date=today + timedelta(days=3), progress_percent=60, accepted_at=now - timedelta(hours=12), accepted_by=ops_user),
        ]

        notes = [
            OfficialNote.objects.create(institution=institution, created_by=assistant_user, related_contact=contacts[0], related_meeting=meetings[1], title="Confirm Apex Cloud Executive Seating & NDA", content="Have printed NDA copies ready 15 minutes before the 15:00 meeting.", priority="urgent", is_pinned=True, remind_at=now + timedelta(minutes=90)),
            OfficialNote.objects.create(institution=institution, created_by=admin_user, title="Q4 Board Deck Sign-off Reminder", content="Verify revenue bridge slide with Elena before publishing.", priority="urgent", is_pinned=True, remind_at=now + timedelta(hours=3)),
            OfficialNote.objects.create(institution=institution, created_by=ops_user, related_contact=contacts[2], title="Vanguard Dock Access Badges", content="Send license plates for Friday site visit.", priority="normal", remind_at=now + timedelta(days=1)),
            OfficialNote.objects.create(institution=institution, created_by=finance_user, title="Wire Transfer Cutoff — Friday 16:00", content="Ensure international vendor batch is approved before bank cutoff.", priority="normal", remind_at=now + timedelta(days=2)),
            OfficialNote.objects.create(institution=institution, created_by=assistant_user, title="Townhall AV & Microphone Check", content="Test wireless mics and live stream link in Main Auditorium.", priority="normal", remind_at=now + timedelta(hours=2)),
            OfficialNote.objects.create(institution=institution, created_by=ops_user, title="Renew SSL & API Keys Inventory", content="Completed annual certificate audit with zero findings.", priority="normal", is_resolved=True, resolved_at=now - timedelta(hours=5), resolution_note="Verified and archived"),
        ]

        AgendaItem.objects.bulk_create(
            [
                AgendaItem(owner_institution=institution, meeting=meetings[0], title="Executive Operations Sync", description="Weekly KPI review", start_datetime=meetings[0].start_time, end_datetime=meetings[0].end_time, priority="high", completed=True),
                AgendaItem(owner_institution=institution, meeting=meetings[1], title="Apex Cloud Partnership Review", description="SLA & roadmap sign-off", start_datetime=meetings[1].start_time, end_datetime=meetings[1].end_time, priority="high"),
                AgendaItem(owner_institution=institution, meeting=meetings[2], title="Annual Leadership Townhall", description="All-hands Q4 briefing", start_datetime=meetings[2].start_time, end_datetime=meetings[2].end_time, priority="medium"),
                AgendaItem(owner_institution=institution, meeting=meetings[3], title="Q4 Financial Audit Sign-off", description="Audit review", start_datetime=meetings[3].start_time, end_datetime=meetings[3].end_time, priority="high"),
                AgendaItem(owner_institution=institution, meeting=meetings[4], title="Vanguard Logistics Kickoff", description="Phase 1 integration", start_datetime=meetings[4].start_time, end_datetime=meetings[4].end_time, priority="medium"),
                AgendaItem(owner_institution=institution, title="Quarterly Security Review", description="Internal compliance checkpoint", start_datetime=dt_at(3, 11, 0), end_datetime=dt_at(3, 12, 0), priority="low"),
            ]
        )

        ChatMessage.objects.bulk_create(
            [
                ChatMessage(institution=institution, sender=ops_user, is_broadcast=True, body="Good morning team! Please ensure Q4 status updates are logged before 16:00 today.", is_read=True),
                ChatMessage(institution=institution, sender=finance_user, is_broadcast=True, body="Finance budget templates are now live in the shared drive for department heads.", is_read=True),
                ChatMessage(institution=institution, sender=assistant_user, recipient=admin_user, is_urgent=True, body="Daniel, Olivia Vance from Apex Cloud confirmed 15:00 in Conference Room 2. Printed NDA is on your desk.", is_read=False),
                ChatMessage(institution=institution, sender=admin_user, recipient=assistant_user, body="Thanks Marcus, please also ask Elena to join for the last 15 minutes.", is_read=True),
                ChatMessage(institution=institution, sender=staff_user, recipient=ops_user, body="Vanguard onboarding checklist is 80% ready — awaiting final SSO metadata.", is_read=False),
                ChatMessage(institution=institution, sender=ops_user, recipient=admin_user, body="SLA package PDF is ready for your final review whenever you have a minute.", is_read=False),
            ]
        )

        Notification.objects.bulk_create(
            [
                Notification(institution=institution, recipient=admin_user, title="Upcoming Meeting (15:00)", message="Apex Cloud Partnership Review — Conference Room 2", link="/meetings"),
                Notification(institution=institution, recipient=admin_user, title="Task Progress Updated (75%)", message="Finalize Q4 Enterprise SLA Package updated by Claire Bennett", link="/tasks"),
                Notification(institution=institution, recipient=admin_user, title="Urgent Note Reminder", message="Confirm Apex Cloud Executive Seating & NDA", link="/official-notes"),
                Notification(institution=institution, recipient=admin_user, title="Scheduled Guest Today (14:30)", message="Olivia Vance & Product Team — Executive Lounge", link="/visits"),
            ]
        )

        admin_user.dashboard_preferences = {
            "show_pin_bar": True,
            "show_countdown": True,
            "show_reminders": True,
            "show_meetings": True,
            "show_tasks": True,
            "show_notes_card": True,
            "show_visits": True,
            "show_agenda": True,
            "pinned_items": [
                {
                    "id": f"meeting-{meetings[1].id}",
                    "kind": "meeting",
                    "source_id": meetings[1].id,
                    "title": meetings[1].title,
                    "subtitle": "15:00",
                    "link": "/meetings",
                },
                {
                    "id": f"note-{notes[0].id}",
                    "kind": "note",
                    "source_id": notes[0].id,
                    "title": notes[0].title,
                    "subtitle": "Conference Room 2",
                    "link": "/official-notes",
                },
                {
                    "id": f"task-{tasks[0].id}",
                    "kind": "task",
                    "source_id": tasks[0].id,
                    "title": tasks[0].title,
                    "subtitle": "Claire Bennett",
                    "link": "/tasks",
                },
            ],
        }
        admin_user.save(update_fields=["dashboard_preferences"])

        self.stdout.write(
            self.style.SUCCESS(
                "Seeded Northstar Business Solutions demo tenant successfully!\n"
                f"  Institution : {institution.name} (ID: {institution.id})\n"
                f"  Login Email : daniel.hart@northstar-demo.local\n"
                f"  Password    : {password}\n"
                "  Users       : 6 | Contacts: 6 | Calls: 6 | Meetings: 6 | Visits: 6 | Tasks: 6 | Notes: 6 | Chat: 6"
            )
        )
