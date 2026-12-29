# Protokol360

## Multi-Tenant Executive Operations & Digital Assistant Platform

**Project Type:** Full-Stack Multi-Tenant SaaS / Enterprise Operations  
**Role:** Solo Full-Stack Product Engineer (Architecture, Backend, Frontend, DevOps)  
**Status:** Production VDS Deployment — Active Institutional Pilot & Individual Users  
**Live Product:** [protokol360.com](https://protokol360.com)  
**Source Repository:** [github.com/aliince77/protokol360](https://github.com/aliince77/protokol360)

> **Privacy Note:** To protect client confidentiality, this case study does not disclose real organization names or user data. All screenshots below come from a dedicated synthetic demo tenant (**Northstar Business Solutions**).

---

## Executive Summary

**Protokol360** is a production-deployed executive assistant and operational workflow platform built for leadership offices, municipalities, corporate teams, and individual professionals. It consolidates daily scheduling, task delegation, executive notes, visitor & guest tracking, corporate contacts, call logs, internal real-time messaging, and audit-ready reporting into a single role-aware workspace.

Deployed on a dedicated Linux VDS with Docker Compose, Nginx, and HTTPS, Protokol360 is actively used in a live institutional pilot alongside individual users. Real-world feedback from daily operations directly drives ongoing product iterations.

---

## The Business Challenge

Executive and administrative teams frequently manage their day across fragmented tools:

- Meetings and events in standalone calendars
- Tasks and follow-ups in spreadsheets or messaging apps
- Visitor and guest logs on paper or isolated lists
- Urgent reminders and phone callbacks in ad-hoc notes

This fragmentation causes missed follow-ups, duplicated communication, poor visibility across leadership and staff, and no unified audit trail.

**Goal:** Build a secure, multi-tenant workspace where every team member sees only their organization's data, tailored to their exact operational role, accessible seamlessly on both desktop and mobile (PWA).

---

## Solution Overview

Protokol360 unifies the entire daily operations cycle inside one cohesive interface:

- **Executive Dashboard:** Persistent **Pin Bar** (up to 5 scrollable rows for recurring items), next-meeting countdown, today's urgent reminders, **drag-and-drop card ordering** (with mobile ordering in Settings), live auto-refresh notifications, and an interactive Agenda calendar.
- **Tasks & Progress Tracking:** Role-scoped assignment, priority levels, acceptance timestamps, comment threads, and 0–100% progress tracking.
- **Meetings & Events:** Scheduling with location management, bulk participant selection by contact category, and automatic end-of-day completion.
- **Visitor & Guest Tracking:** Separate tracking for incoming guests and outgoing official visits, linked to contacts and convertible directly from notes.
- **Unified Agenda:** Day, week, and month views combining meetings, tasks, reminders, and visits with quick-create actions.
- **Corporate Directory & Call Logs:** Turkish-aware search, column-mapped Excel/CSV import, callback queues, and permission-gated exports.
- **Internal Real-Time Messaging:** Organization-wide broadcast channel, direct 1-on-1 messaging, urgent flags, and reusable quick templates.
- **Notes & Reminders:** Pinned/urgent notes with one-click conversion into Meetings, Events, Guests, or Visits.
- **Audit & Operational Reporting:** Date-filtered summaries and formula-safe Excel/CSV/Print exports with audit logging.
- **Security, Mobile & UX:** 6-tier RBAC, strict tenant isolation, optional TOTP (QR) & Email OTP 2FA, Cross-Platform PWA (iOS & Android) with VAPID Web Push & app icon badging, 5 themes (including Dark Mode), and an interactive in-app & public User Guide (`/guide`, `/help`).

---

## Technical Architecture

| Layer | Technologies |
|---|---|
| **Backend** | Python 3.13, Django 6.1, Django REST Framework, SimpleJWT |
| **Frontend** | Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS, Shadcn/UI |
| **Database** | PostgreSQL 16 |
| **Infrastructure** | Docker, Docker Compose, Nginx (Reverse Proxy + SSL/Let's Encrypt) |
| **Mobile & Push** | Progressive Web App (Service Worker, Manifest, VAPID Web Push, Badging API) |
| **Quality & Backups** | GitHub Actions CI (Django tests, ESLint, `tsc`, Vitest) & automated compressed `pg_dump` backups |

**Request Flow:** Browser / Mobile PWA → Nginx (HTTPS) → Next.js App Router / Django REST API → PostgreSQL (Tenant-Scoped Queries).

---

## Key Product & Engineering Decisions

### 1. Strict Multi-Tenant Isolation & 6-Tier RBAC
Every operational query is scoped to the authenticated user's organization (`institution`), enforced at the API viewset and permission-class level across six distinct roles (*System Admin, Institution Admin, Institution System Admin, Private Secretary, Staff, Viewer*).

### 2. Configurable Workspace Across Desktop & Mobile
Users can hide unused dashboard modules, reorder cards via drag-and-drop on desktop or up/down controls on mobile, pin recurring items to a persistent top bar, and switch between 5 color themes.

### 3. Frictionless Note-to-Schedule Conversion
Instead of re-entering information, administrative staff can convert any quick note or reminder directly into a scheduled Meeting, Event, Guest, or Visit with one click.

### 4. Zero-Install Mobile Experience (PWA + Web Push)
To avoid app store friction while still delivering native-like alerts, Protokol360 ships as an installable PWA for iOS and Android with silent JWT token refresh, VAPID Web Push notifications, and app icon badging.

### 5. Built-In Feedback Loop & Public/In-App Documentation
Users can rate the platform, submit bug reports or feature requests with pasted screenshots (`Ctrl+V`), and receive direct admin responses via notifications. A searchable, printable User Guide (`/guide` & `/help`) ships directly inside the app.

---

## Real-World Usage

- **Live VDS Deployment:** Running continuously in production behind Nginx SSL with automated daily PostgreSQL backups.
- **Active Institutional Pilot:** Used daily by leadership and administrative staff to coordinate meetings, visitors, tasks, and internal communication.
- **Individual Adoption:** Also used by individual professionals for personal task, note, and reminder management.
- **Iterative Product Evolution:** Direct user feedback from pilot operations has driven features such as one-click note conversion, persistent Pin Bar, mobile card ordering, and dark-mode refinements.

---

## Selected Demo Screenshots

*All screenshots below were captured using the synthetic **Northstar Business Solutions** demo tenant.*

### Executive Dashboard

![Executive dashboard with Pin Bar, meeting countdown, reminders, and calendar](../frontend/public/guide/Main_DashBoard_1.png)

![Executive dashboard lower modules and drag-and-drop cards](../frontend/public/guide/Main_DashBoard_2.png)

### Unified Agenda & Meetings

![Unified calendar and agenda](../frontend/public/guide/Agenda.png)

![Meetings and events management](../frontend/public/guide/Meetings-Events.png)

### Visitor & Guest Management

![Visitor and guest management](../frontend/public/guide/Vizits_Guests.png)

### Tasks & Internal Messaging

![Task management with assignees, priorities, and progress](../frontend/public/guide/Tasks.png)

![Internal real-time messaging interface](../frontend/public/guide/Messaging_in_Corp.png)

### Notes, Contacts & Call Tracking

![Notes and reminders with one-click conversion](../frontend/public/guide/Notes-Reminders.png)

![Corporate contact directory](../frontend/public/guide/Contacts.png)

![Call history and callback tracking](../frontend/public/guide/Calls.png)

### Reporting, Administration & User Experience

![Operational reporting dashboard](../frontend/public/guide/Reports.png)

![User and role management](../frontend/public/guide/Users.png)

![Notification center and Web Push settings](../frontend/public/guide/Push_Notifications.png)

![Settings — themes, module visibility, and mobile card ordering](../frontend/public/guide/Settings_1.png)

![Built-in Help & User Guide](../frontend/public/guide/Help_App_Guide.png)

---

## My Responsibilities

- Translated real-world executive and administrative workflows into modular software requirements.
- Architected and built the Django REST API, PostgreSQL schema, multi-tenant RBAC, and audit logging.
- Designed and implemented the Next.js / TypeScript frontend, PWA capabilities, and responsive mobile UX.
- Configured Docker Compose production deployment, Nginx SSL, automated backups, and GitHub Actions CI.
- Collaborated with pilot users to prioritize and ship iterative improvements.

---

## Availability

I am available for international freelance and contract engagements (Upwork / Remote) focused on:

- **Multi-Tenant SaaS Platforms & B2B Portals** (Django / DRF + Next.js / TypeScript)
- **Executive Dashboards & Internal Operations Tools**
- **Workflow Automation, RBAC & Audit-Ready Reporting Systems**
- **Production Docker + PostgreSQL Deployments**

**GitHub:** [@aliince77](https://github.com/aliince77)  
**Product:** [Protokol360](https://protokol360.com)
