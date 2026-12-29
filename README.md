<p align="center">
  <img src="docs/brand/protokol360-logo.svg" alt="Protokol360 — Complete institutional workflow in one hub." width="540">
</p>

<p align="center">
  <strong><a href="README.md">English</a> &nbsp;|&nbsp; <a href="README.tr.md">Türkçe</a></strong>
</p>

# Protokol360 — Multi-Tenant Executive & Protocol Management SaaS

> **Enterprise-grade operations platform for executive offices, public institutions, municipalities, and leadership teams.**  
> Live Production: **[protokol360.com](https://protokol360.com)** &nbsp;|&nbsp; 📄 **[Read the Full English Case Study →](docs/CASE_STUDY_EN.md)**

![Python](https://img.shields.io/badge/Python-3.13-3776AB?logo=python&logoColor=white)
![Django](https://img.shields.io/badge/Django-6.1-092E20?logo=django&logoColor=white)
![DRF](https://img.shields.io/badge/DRF-3.18-A30000)
![Next.js](https://img.shields.io/badge/Next.js-16.5-000000?logo=next.js&logoColor=white)
![React](https://img.shields.io/badge/React-19.3-61DAFB?logo=react&logoColor=black)
![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?logo=typescript&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-16-4169E1?logo=postgresql&logoColor=white)
![Docker](https://img.shields.io/badge/Docker-Compose-2496ED?logo=docker&logoColor=white)

---

## Executive Summary

**Protokol360** is a full-stack, multi-tenant SaaS platform engineered to centralize the daily workflow of executive offices (governorships, district governorates, municipalities, corporate boards, and private secretariats). It replaces fragmented spreadsheets, messaging apps, and paper logs with a unified, audit-logged, mobile-ready Progressive Web App (PWA).

Built with **Django REST Framework + PostgreSQL** on the backend and **Next.js 16 (App Router, React 19, TypeScript, Tailwind CSS v4, Shadcn/UI)** on the frontend, deployed in a containerized **Docker Compose + Nginx + Let's Encrypt SSL** production stack.

---

## Key Engineering & Security Highlights

- **Strict Multi-Tenant Data Isolation:** Every operational model and API queryset is scoped to the authenticated user's institution (`scope_to_institution`), preventing cross-tenant data access even on direct object lookups.
- **6-Tier Role-Based Access Control (RBAC):** Fine-grained permissions across `System Admin`, `Institution Admin`, `Institution System Admin`, `Private Secretary`, `Staff`, and `Viewer` roles, with soft-deactivation instead of destructive user deletion.
- **Authentication & 2FA Hardening:**
  - JWT (`SimpleJWT`) with automatic silent refresh and resilience against transient mobile network drops on device wake-up.
  - Optional **TOTP Authenticator (QR code)** and **Email OTP** two-factor verification.
  - HTTPS enforcement (`SECURE_SSL_REDIRECT`, HSTS preload), strict CORS, and scoped DRF rate throttling (`anon`, `user`, `auth`, `public_request`).
- **Cross-Platform PWA & Web Push Notifications:**
  - Installable on **iOS (Safari Home Screen)** and **Android (Chrome WebAPK)** with a custom Service Worker (`sw.js`).
  - Real-time **VAPID Web Push** (`pywebpush`) supporting Apple Push, Google FCM, and Windows WNS with per-subscription `aud` isolation, unique notification stacking tags, and **PWA App Icon Badging** (`setAppBadge`).
- **Auditability & Export Safety:**
  - Full `AuditLog` trail for sensitive actions and bulk exports.
  - Tabular `.xlsx` and `.csv` export engine with **CSV/Excel formula-injection neutralization**.
- **Automated CI & Production Backups:**
  - GitHub Actions CI running Django test suites alongside Frontend ESLint, `tsc --noEmit`, Node unit tests, and Vitest component tests.
  - Automated daily `pg_dump | gzip` PostgreSQL backups with 14-day retention.

---

## Core Platform Modules

| Module | Capabilities |
| :--- | :--- |
| **Executive Dashboard & Live Agenda** | Next-meeting countdown, daily reminder strip, user-customizable dashboard cards (`dashboard_preferences`), interactive Month/Week/Day calendar, and live auto-refresh on incoming updates. |
| **Meetings & Events** | Dual `Meeting` / `Event` tracking, category-based bulk participant selection, automatic completion after end time, location history, and instant push/bell alerts. |
| **Visits & Guests** | Dedicated **Incoming Guests** & **Outgoing Visits** log with delegation headcount, contact directory linking, status tracking, calendar integration, and Excel/CSV export. |
| **Official Notes & Reminders** | Pinned & urgent executive notes, default end-of-day reminder scheduling, resolution notes, and 1-click conversion into a scheduled Meeting or Event. |
| **Tasks & Progress Tracking** | Task delegation, acceptance timestamps, percentage progress updates, comment threads, and real-time assignee notifications. |
| **Corporate Directory** | Turkish-aware fuzzy search (`İ/I` normalization), favorites, category management, `.xlsx`/`.csv` column-mapping bulk importer, and manager-restricted exports. |
| **Call Traffic & Callbacks** | Incoming, outgoing, and missed call logging with dedicated callback queue badges. |
| **Internal Real-Time Chat** | Direct 1-to-1 and institution-wide broadcast channels, urgent message flags, and customizable quick-reply templates. |
| **Multi-Tenant Onboarding** | Public registration portal (Institution / Company / Individual) with admin approval workflow, transactional onboarding emails (Brevo SMTP), and showcase review moderation. |
| **Support Feedback & Reviews** | In-app star ratings and bug/feature feedback with file upload & `Ctrl+V` clipboard screenshot paste, plus admin reply notifications. |
| **5-Theme UI System** | Light, Dark, Ocean, Emerald, and Amber themes with full dark-mode surface and contrast support. |

---

## System Architecture

```text
┌──────────────────────────────────────────────────────────┐
│                  Nginx 1.27 (TLS / HTTPS)                │
│         Reverse Proxy • Static/Media • Security Headers  │
└───────────────┬──────────────────────────┬───────────────┘
                │                          │
                ▼                          ▼
┌───────────────────────────┐  ┌───────────────────────────┐
│   Next.js 16 Frontend     │  │  Django 6.1 + DRF API     │
│   React 19 • TypeScript   │  │  SimpleJWT • RBAC • Push  │
│   Tailwind v4 • PWA/SW    │  │  Gunicorn • 13 Apps       │
└───────────────────────────┘  └─────────────┬─────────────┘
                                             │
                                             ▼
                               ┌───────────────────────────┐
                               │      PostgreSQL 16        │
                               │  Daily Automated Backups  │
                               └───────────────────────────┘
```

---

## Tech Stack

- **Backend:** Python 3.13, Django 6.1, Django REST Framework 3.18, SimpleJWT 5.5, PyWebPush 2.5, Pillow 12, Gunicorn 23
- **Frontend:** Next.js 16.5 (Turbopack, standalone), React 19.3, TypeScript 5, Tailwind CSS v4, Shadcn/UI, Radix UI, Zustand, TanStack Query, Axios
- **Database & Infrastructure:** PostgreSQL 16, Docker & Docker Compose, Nginx 1.27, Let's Encrypt SSL, GitHub Actions CI

---

## Repository Structure

```text
protokol360/
├── backend/
│   ├── apps/
│   │   ├── accounts/        # Custom user, JWT, TOTP/Email 2FA, RBAC, preferences
│   │   ├── agendas/         # Personal & institutional agenda items
│   │   ├── auditlogs/       # Audit trail & formula-safe XLSX/CSV exporters
│   │   ├── calls/           # Call traffic & callback queue
│   │   ├── chat/            # Direct & broadcast internal messaging + templates
│   │   ├── contacts/        # Directory, categories, Excel/CSV importer
│   │   ├── dashboard/       # Aggregated metrics & unified calendar API
│   │   ├── institutions/    # Multi-tenant orgs, onboarding requests, reviews, feedback
│   │   ├── meetings/        # Meetings & events, participants, auto-completion
│   │   ├── notifications/   # In-app notifications & VAPID Web Push
│   │   ├── official_notes/  # Executive notes, reminders & meeting conversion
│   │   ├── tasks/           # Task delegation, acceptance & progress comments
│   │   └── visits/          # Incoming guests & outgoing visits tracking
│   ├── config/              # Settings (base/dev/prod) & root URLs
│   └── manage.py
├── frontend/
│   ├── app/                 # Next.js App Router pages & layouts
│   ├── public/              # Service Worker (sw.js), PWA icons & assets
│   └── src/
│       ├── components/      # Modular UI & domain dialogs
│       ├── services/        # Typed API clients & token refresh interceptors
│       ├── store/           # Zustand auth & theme stores
│       └── lib/             # RBAC helpers, Turkish text/phone utils, QR generator
├── deploy/nginx/            # Production Nginx reverse-proxy configuration
├── docs/brand/              # SVG logos & brand guidelines
└── docker-compose.prod.yml  # Production multi-container orchestration
```

---

## Local Development Setup

### 1. Backend (Django)
```bash
cd backend
python -m venv venv
# Windows: venv\Scripts\activate | Linux/macOS: source venv/bin/activate
pip install -r requirements.txt
python manage.py migrate
python manage.py runserver
```

### 2. Frontend (Next.js)
```bash
cd frontend
npm install
npm run dev
```

### 3. Running Tests & Quality Checks
```bash
# Backend test suite
python backend/manage.py test

# Frontend lint, typecheck & unit/UI tests
cd frontend && npm run lint && npx tsc --noEmit && npm test -- --run
```

---

## Author & Freelance Availability

**Ali İnce** — Full-Stack Software Engineer (`Python / Django` • `Next.js / TypeScript` • `PostgreSQL` • `Docker`)

- Designed and built **Protokol360** end-to-end from system architecture, multi-tenant RBAC, and Web Push infrastructure to responsive UI/UX and production Docker deployment.
- **Available for international freelance & contract projects** (SaaS platforms, admin dashboards, multi-tenant portals, API architecture, and legacy-to-modern migrations).

---

## License

Copyright © 2026 Protokol360. All rights reserved.
