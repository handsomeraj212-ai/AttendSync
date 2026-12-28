# AttendSync AI — Aditya University
**Intelligent CYF Permission & Attendance Management System**

AttendSync AI is a staff-only academic operations platform designed for Aditya University’s **Choose Your Faculty (CYF)** system. When an HOD uploads and verifies an approved permission letter (even if sanctioned by the Dean or Principal), AttendSync AI deterministically maps each listed student to their individual CYF timetable, identifies the exact affected courses, periods, and faculty members, and distributes eligible roll numbers directly to those faculty in real time.

> **Strict Institutional Scope:** Staff-only (`ADMIN`, `HOD`, `FACULTY`). No student login, no student portal, no public registration, and no automatic modification of the university ERP attendance portal.

---

## Quick Start (Synthetic Demo Mode — No Credentials Required)

Requires **Node.js 22+**.

```bash
npm ci
npm run dev
```

Open **http://127.0.0.1:5173** in your browser.
- Starts in clearly labeled **DEMO · Synthetic** mode with **3 departments (ECE, CSE, EEE), 20 faculty members, 150 students, 10 courses, 20 CYF course offerings, and individual CYF timetables**.
- Switch between **HOD**, **FACULTY**, and **ADMIN** using the sidebar Demo Role selector (automatically disabled in production Supabase mode).
- Demo changes persist in `localStorage` and can be reset at any time via **Reset demo data**.

---

## Production Build & Tests

```bash
npm run build
npm test
npm run preview
```

---

## Local PaddleOCR Document Processing (Optional, Zero Cloud Credentials)

AttendSync AI keeps confidential permission letters on-premise and never sends them to external AI services without institutional authorization.

To run the optional local PaddleOCR microservice:
```bash
cd document-processing
pip install -r requirements.txt
uvicorn server:app --host 127.0.0.1 --port 8001
```

Configure `VITE_LOCAL_OCR_URL=http://127.0.0.1:8001` in `.env.local` (or under Admin → Settings). If the local OCR server is not running, the app gracefully falls back to embedded PDF text extraction, manual HOD verification, or clearly labeled synthetic sample extraction in demo mode.

---

## Connecting a Real Supabase Backend

See [SUPABASE_SETUP.md](SUPABASE_SETUP.md) for complete instructions on:
- Applying `supabase/migrations/202612270001_initial.sql` and `202612270002_full_academic_schema.sql`
- Disabling public sign-ups and anonymous authentication
- Provisioning Admin, HOD, and Faculty staff accounts
- Verifying Row Level Security (RLS), Private Storage, and Realtime updates

---

## Architecture Overview

```
src/
  components/         # KpiCard, AnalyticsCharts (Recharts), PeriodCard
  layouts/            # Responsive DashboardLayout with dark mode & global search
  pages/
    admin/            # 12 Admin pages + ExcelImportPage
    hod/              # 8 HOD pages + 5-step UploadPermissionWizard
    faculty/          # Read-only Faculty dashboard, timeline, notifications
    auth/             # Staff-only LoginPage
  lib/
    cyfEngine.ts      # Deterministic individual CYF interval matching engine
    syntheticData.ts  # 3 depts, 20 faculty, 150 students, 10 courses synthetic seed
    documentProcessor.ts # SHA-256 hashing, local PaddleOCR adapter, PDF text parser
    excelEngine.ts    # 8-entity Excel templates, strict validation & error export
  services/
    backend.ts        # Supabase Auth, Storage, RPCs, Realtime
  types/
    index.ts          # Full TypeScript domain models
supabase/
  migrations/         # Incremental SQL schema, RLS, private storage & RPCs
  functions/          # Optional server-side validation Edge Function
document-processing/  # Local Python PaddleOCR + OpenCV preprocessing service
public/               # PWA manifest, static-only service worker, icons
tests/                # Automated unit tests + Playwright smoke test
```
