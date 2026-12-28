# Supabase Production Setup Guide — AttendSync AI

This guide explains how authorized Aditya University IT administrators configure a live Supabase backend for AttendSync AI. **Never commit real credentials, service-role keys, or database passwords to Git.**

---

## 1. Create an Authorized Supabase Project
1. Sign in to the institutional Supabase organization and create a new project (e.g., `attendsync-aditya-prod`) in the Mumbai (`ap-south-1`) region.
2. Open **Project Settings → API** (or the **Connect** dialog) and note:
   - **Project URL**: `https://YOUR_PROJECT_REF.supabase.co`
   - **Publishable Key** (or legacy `anon` public key): `YOUR_PUBLISHABLE_KEY`
3. **Never** place the `service_role` or `secret` key in any `VITE_*` frontend variable.

---

## 2. Configure Frontend Environment Variables
Copy `.env.example` to `.env.local` (for local testing) or configure in Vercel Project Settings:

```env
VITE_SUPABASE_URL=https://YOUR_PROJECT_REF.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=YOUR_PUBLISHABLE_KEY
# Optional local PaddleOCR server (on-premise only):
# VITE_LOCAL_OCR_URL=http://127.0.0.1:8001
```

When both `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` (or `VITE_SUPABASE_ANON_KEY`) are set, AttendSync AI automatically switches to **Production Staff Mode**:
- Demo role switching is completely disabled.
- Synthetic demo data is disabled.
- Staff must authenticate via Supabase Auth.

---

## 3. Apply Database Migrations
Run the two migrations in order via the **Supabase SQL Editor** or Supabase CLI (`supabase db push`):

1. `supabase/migrations/202612270001_initial.sql`
2. `supabase/migrations/202612270002_full_academic_schema.sql`

This creates all 14 protected tables (`profiles`, `departments`, `students`, `faculty`, `courses`, `course_offerings`, `student_enrollments`, `timetable_slots`, `academic_calendar`, `permission_letters`, `permission_students`, `permission_periods`, `notifications`, `audit_logs`), indexes, check constraints, private storage bucket (`permission-letters`), Row Level Security policies, transactional RPCs, and Realtime publications.

---

## 4. Harden Authentication Settings (CRITICAL)
In the Supabase Dashboard → **Authentication → Providers / Sign In**:

1. **Disable Public User Sign-Ups** (`Allow new users to sign up` = **OFF**).
2. **Disable Anonymous Sign-Ins** (`Allow anonymous sign-ins` = **OFF**).
3. Disable social OAuth providers unless configured with restricted institutional Google Workspace / Azure AD SSO.
4. Enable strong password policies and email verification.

---

## 5. Provision Staff Accounts & Assign Roles
Students must **never** receive accounts. Provision staff exclusively through the Supabase Authentication Console (**Authentication → Users → Add User**), then map their UUIDs in `public.profiles` using the privileged SQL Editor:

```sql
-- Replace placeholders with real Auth User UUIDs
INSERT INTO public.profiles (id, name, role, department, faculty_id, email, designation, is_active)
VALUES
  ('<ADMIN_UUID>', 'University Administrator', 'admin', 'ALL', NULL, 'admin@adityauniversity.edu.in', 'Dean of Academic Operations', true),
  ('<HOD_ECE_UUID>', 'Dr. Kavitha Rao', 'hod', 'ECE', NULL, 'hod.ece@adityauniversity.edu.in', 'HOD – ECE', true),
  ('<FACULTY_F01_UUID>', 'Prof. Meera Shah', 'faculty', 'ECE', 'F01', 'meera.shah@adityauniversity.edu.in', 'Associate Professor', true);
```

- `faculty_id` MUST match the exact `faculty_id` / `faculty_code` used in the CYF timetables.
- `department` MUST match the department code used in `public.students`.
- End users cannot insert, update, or escalate roles in `public.profiles`.

---

## 6. Private Storage Bucket Verification
The migrations create a **private** bucket named `permission-letters`:
- `public = false`
- `file_size_limit = 8388608` (8 MB)
- `allowed_mime_types = ['application/pdf', 'image/png', 'image/jpeg']`
- Only authenticated `hod` users may upload/read inside their own `<auth.uid()>/...` prefix.
- Faculty and anonymous users have zero access to original permission letters.

---

## 7. Verify Row Level Security (RLS)
Before going live, verify the following security invariants using separate Admin, HOD, Faculty, and unauthenticated (`anon`) sessions:

- [ ] Anonymous (`anon`) requests to all 14 tables return empty / permission denied.
- [ ] Faculty `F01` can only read `permission_periods` and `notifications` where `faculty_id = 'F01'`.
- [ ] Faculty cannot query `permission_letters`, cannot upload to `permission-letters` bucket, and cannot call `publish_permission_v2` or `revoke_permission_v2`.
- [ ] HOD of `ECE` cannot publish permissions containing `CSE` students (blocked by transactional RPC).
- [ ] HOD cannot directly `INSERT`, `UPDATE`, or `DELETE` tables; all writes go through role-checked RPCs.
- [ ] Admin can run `import_academic_data` / view university-wide records and audit logs.

---

## 8. Realtime & Optional Edge Function
- Migrations automatically add `permission_periods` and `notifications` to the `supabase_realtime` publication.
- To deploy the optional server-side validation Edge Function:
  ```bash
  supabase functions deploy validate-permission
  ```
