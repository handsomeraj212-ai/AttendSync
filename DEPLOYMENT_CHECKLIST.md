# Production Deployment Checklist — AttendSync AI (Aditya University)

Use this checklist before moving AttendSync AI from Synthetic Demo Mode to an institutional pilot or campus-wide production deployment.

---

## 1. Supabase Database & Security Verification
- [ ] Create dedicated institutional Supabase project (`ap-south-1` recommended).
- [ ] Apply all three SQL migrations in order:
  1. `supabase/migrations/202612270001_initial.sql`
  2. `supabase/migrations/202612270002_full_academic_schema.sql`
  3. `supabase/migrations/202612270003_import_bundle_and_hardening.sql`
- [ ] Confirm **Allow new users to sign up** is **OFF**.
- [ ] Confirm **Allow anonymous sign-ins** is **OFF**.
- [ ] Provision Admin, HOD, and Faculty users via Supabase Auth Console and map UUIDs in `public.profiles`.
- [ ] Confirm `permission-letters` Storage bucket has `public = false`, 8 MB limit, and `['application/pdf','image/png','image/jpeg']` MIME filter.
- [ ] Run RLS verification tests with live JWTs:
  - [ ] Anonymous user gets zero rows on all 14 tables.
  - [ ] Faculty `F01` reads only `permission_periods` & `notifications` for `F01`; gets denied on `permission_letters`, Storage upload, `publish_permission_v2`, and `revoke_permission_v2`.
  - [ ] HOD (`ECE`) cannot publish letters containing `CSE` students or revoke `CSE` letters.
  - [ ] Admin can execute `import_academic_bundle`, `admin_upsert_department`, `admin_upsert_student`, and calendar RPCs.
- [ ] Confirm `permission_periods` and `notifications` are present in `supabase_realtime` publication.

---

## 2. Frontend Deployment (Vercel)
- [ ] Connect repository to Vercel (Framework Preset: **Vite**, Build Command: `npm run build`, Output Directory: `dist`).
- [ ] Set environment variables in Vercel Project Settings:
  - `VITE_SUPABASE_URL`
  - `VITE_SUPABASE_PUBLISHABLE_KEY`
  - (Optional on-premise OCR) `VITE_LOCAL_OCR_URL`
- [ ] Verify **no** `service_role` key, database password, or external AI API key is present in any `VITE_*` variable.
- [ ] Confirm production URL loads directly to the **Staff Sign-In** screen with **no** Demo Mode banner or role switcher.
- [ ] Verify PWA manifest (`/manifest.webmanifest`) and static-shell service worker (`/sw.js`) register cleanly without caching Supabase API calls.

---

## 3. Local PaddleOCR Microservice (Optional On-Premise)
- [ ] Deploy `document-processing/` on an internal college Linux/Windows server running **Python 3.10–3.12** (recommended for PaddlePaddle wheel compatibility).
- [ ] Install dependencies: `pip install -r document-processing/requirements.txt`.
- [ ] Restrict CORS origins in `document-processing/server.py` to the official college frontend origin.
- [ ] Verify `/health` returns `{"status":"ok","paddleocr_installed":true}` and test `/ocr` with synthetic letters before real documents.

---

## 4. Academic Data Onboarding
- [ ] Sign in as **Admin** → **Excel Data Import**.
- [ ] Export the official templates and prepare authoritative university data (`Students`, `Departments`, `Faculty`, `Courses`, `CourseOfferings`, `StudentEnrollments`, `CYF`, `Holidays`).
- [ ] Format ISO dates (`YYYY-MM-DD`) and 24h times (`HH:MM`) as text cells.
- [ ] Confirm zero validation errors in the Import Validation Preview before committing.
- [ ] Check **Admin → Overview → Data Validation & Health** for 0 timetable conflicts.

---

## 5. Honest Documentation of Remaining Limitations
1. **Live Supabase Not Connected in This Dev Environment**: No `.env.local` credentials exist in this workspace. All SQL migrations, RLS policies, and RPCs have been statically audited and verified for syntax/policy invariants, but live execution against an institutional Supabase project is required during IT staging.
2. **PaddleOCR Runtime Dependency**: OpenCV preprocessing, PDF text extraction, structured letter parsing, schema validation, and the FastAPI `/health` & `/ocr` endpoints were executed and verified locally. Full optical character recognition on scanned images (`paddleocr` + `paddlepaddle`) requires installing those packages on Python 3.10–3.12 (not installed in this Python 3.14 environment).
3. **No Direct ERP Attendance Write-Back**: Faculty view and copy eligible roll numbers in AttendSync AI and continue marking official attendance in Aditya University’s existing ERP portal.
4. **In-App Realtime Notifications Only**: Real-time in-app notifications are implemented via Supabase Realtime; native background mobile push notifications (FCM/APNs) require institutional credentials and Capacitor Push plugin setup if desired later.
5. **Spreadsheet Parser Security Review**: `xlsx` (`0.18.5`) has a known upstream advisory in `npm audit`; college IT should restrict workbook uploads to trusted Admin staff or evaluate a maintained commercial/SheetJS-CDN release before production.
