-- AttendSync AI — Full Academic Schema, CYF Engine, Notifications & RLS Migration
-- Safe incremental migration on top of 202612270001_initial.sql (preserves existing data).

-- 1. DEPARTMENTS
create table if not exists public.departments (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name text not null,
  hod_profile_id uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Extend existing profiles table safely
alter table public.profiles
  add column if not exists email text,
  add column if not exists department_id uuid references public.departments(id) on delete set null,
  add column if not exists designation text default 'Staff',
  add column if not exists is_active boolean not null default true,
  add column if not exists created_at timestamptz not null default now(),
  add column if not exists updated_at timestamptz not null default now();

-- 2. FACULTY
create table if not exists public.faculty (
  id uuid primary key default gen_random_uuid(),
  faculty_code text not null unique,
  profile_id uuid unique references public.profiles(id) on delete set null,
  name text not null,
  department text not null,
  department_id uuid references public.departments(id) on delete set null,
  designation text not null default 'Assistant Professor',
  email text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Extend existing students table safely
alter table public.students
  add column if not exists department_id uuid references public.departments(id) on delete set null,
  add column if not exists semester int not null default 5 check (semester between 1 and 8),
  add column if not exists section text not null default 'A',
  add column if not exists email text,
  add column if not exists status text not null default 'active' check (status in ('active','inactive','graduated')),
  add column if not exists created_at timestamptz not null default now();

-- 3. COURSES
create table if not exists public.courses (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  title text not null,
  department text not null,
  department_id uuid references public.departments(id) on delete set null,
  credits int not null default 3 check (credits between 1 and 6),
  semester int not null default 5 check (semester between 1 and 8),
  created_at timestamptz not null default now()
);

-- 4. COURSE OFFERINGS (Supports multiple faculty teaching the same course under CYF)
create table if not exists public.course_offerings (
  id uuid primary key default gen_random_uuid(),
  offering_code text not null unique,
  course_id uuid not null references public.courses(id) on delete cascade,
  faculty_code text not null references public.faculty(faculty_code) on delete restrict,
  academic_term text not null default '2026-27 ODD',
  section_code text not null default 'CYF-1',
  valid_from date not null default '2020-01-01',
  valid_to date not null default '2099-12-31',
  created_at timestamptz not null default now(),
  check (valid_from <= valid_to)
);

-- 5. STUDENT ENROLLMENTS (Individual student -> selected course offering)
create table if not exists public.student_enrollments (
  id uuid primary key default gen_random_uuid(),
  student_roll text not null references public.students(roll) on delete cascade,
  course_offering_id uuid not null references public.course_offerings(id) on delete cascade,
  status text not null default 'enrolled' check (status in ('enrolled','dropped')),
  enrolled_at timestamptz not null default now(),
  unique (student_roll, course_offering_id)
);

-- 6. TIMETABLE SLOTS (Individual CYF timetable slots)
create table if not exists public.timetable_slots (
  id text primary key,
  course_offering_id uuid references public.course_offerings(id) on delete set null,
  student_roll text not null references public.students(roll) on delete cascade,
  faculty_id text not null,
  faculty_name text not null,
  course_code text not null,
  course_name text not null,
  weekday int not null check (weekday between 0 and 6),
  period text not null,
  start_time time not null,
  end_time time not null,
  room text default 'Academic Block',
  valid_from date not null,
  valid_to date not null,
  created_at timestamptz not null default now(),
  check (start_time < end_time),
  check (valid_from <= valid_to),
  unique (student_roll, faculty_id, course_name, weekday, start_time, end_time, valid_from, valid_to)
);

-- Migrate any existing slots into timetable_slots safely
insert into public.timetable_slots (
  id, student_roll, faculty_id, faculty_name, course_code, course_name,
  weekday, period, start_time, end_time, valid_from, valid_to
)
select
  s.id, s.roll, s.faculty_id, s.faculty_name, upper(left(regexp_replace(s.course, '[^A-Za-z0-9]', '', 'g'), 8)),
  s.course, s.weekday, s.period, s.start_time, s.end_time, s.valid_from, s.valid_to
from public.slots s
on conflict (id) do nothing;

-- 7. ACADEMIC CALENDAR
create table if not exists public.academic_calendar (
  id uuid primary key default gen_random_uuid(),
  date date not null unique,
  title text not null,
  event_type text not null default 'holiday' check (event_type in ('holiday','exam','working_day','event')),
  department text not null default 'ALL',
  is_holiday boolean not null default true,
  created_at timestamptz not null default now()
);

insert into public.academic_calendar (date, title, event_type, is_holiday)
select h.date, 'Scheduled University Holiday', 'holiday', true
from public.holidays h
on conflict (date) do nothing;

-- 8. PERMISSION LETTERS
create table if not exists public.permission_letters (
  id uuid primary key default gen_random_uuid(),
  reference_no text not null default '',
  department text not null,
  authority text not null,
  approval_date date not null,
  start_date date not null,
  end_date date not null,
  start_time time not null,
  end_time time not null,
  reason text not null,
  document_path text unique,
  document_sha256 text,
  extraction_mode text not null default 'manual' check (extraction_mode in ('paddle_ocr','pdf_text','manual','synthetic')),
  status text not null default 'published' check (status in ('draft','published','revoked','expired')),
  verified_by uuid references public.profiles(id) on delete set null,
  verified_at timestamptz,
  revoked_by uuid references public.profiles(id) on delete set null,
  revoked_at timestamptz,
  revocation_reason text,
  created_by uuid not null references public.profiles(id),
  created_at timestamptz not null default now(),
  check (end_date >= start_date and end_date - start_date <= 31),
  check (start_time < end_time)
);

-- 9. PERMISSION STUDENTS (Normalized student list per permission letter)
create table if not exists public.permission_students (
  id uuid primary key default gen_random_uuid(),
  letter_id uuid not null references public.permission_letters(id) on delete cascade,
  student_roll text not null references public.students(roll) on delete restrict,
  created_at timestamptz not null default now(),
  unique (letter_id, student_roll)
);

-- 10. PERMISSION PERIODS (Individual student-faculty-period snapshot records)
create table if not exists public.permission_periods (
  id uuid primary key default gen_random_uuid(),
  letter_id uuid not null references public.permission_letters(id) on delete cascade,
  student_roll text not null references public.students(roll) on delete restrict,
  faculty_id text not null,
  faculty_name text not null,
  course_code text not null default '',
  course_name text not null,
  date date not null,
  period text not null,
  start_time time not null,
  end_time time not null,
  overlap_minutes int not null default 60 check (overlap_minutes > 0),
  period_minutes int not null default 60 check (period_minutes > 0),
  status text not null default 'published' check (status in ('published','revoked','expired')),
  acknowledged_at timestamptz,
  created_at timestamptz not null default now(),
  unique (letter_id, student_roll, faculty_id, course_name, date, start_time, end_time)
);

-- 11. NOTIFICATIONS (Faculty-scoped in-app notification feed)
create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  recipient_profile_id uuid references public.profiles(id) on delete cascade,
  faculty_id text not null,
  letter_id uuid references public.permission_letters(id) on delete cascade,
  type text not null check (type in ('permission_published','permission_revoked','permission_modified','upcoming_period')),
  title text not null,
  message text not null,
  is_read boolean not null default false,
  read_at timestamptz,
  created_at timestamptz not null default now()
);

-- 12. AUDIT LOGS
create table if not exists public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references public.profiles(id) on delete set null,
  actor_name text not null,
  actor_role text not null check (actor_role in ('admin','hod','faculty','system')),
  department text not null,
  action text not null,
  entity_type text not null default 'permission_letter',
  entity_id text,
  detail text not null,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

-- INDEXES
create index if not exists idx_students_dept on public.students(department);
create index if not exists idx_faculty_dept on public.faculty(department);
create index if not exists idx_timetable_roll_day on public.timetable_slots(student_roll, weekday);
create index if not exists idx_timetable_faculty on public.timetable_slots(faculty_id);
create index if not exists idx_perm_letters_dept_status on public.permission_letters(department, status);
create index if not exists idx_perm_letters_sha256 on public.permission_letters(document_sha256) where document_sha256 is not null;
create index if not exists idx_perm_periods_faculty_date on public.permission_periods(faculty_id, date);
create index if not exists idx_perm_periods_letter on public.permission_periods(letter_id);
create index if not exists idx_notifications_faculty_read on public.notifications(faculty_id, is_read, created_at desc);
create index if not exists idx_audit_logs_dept_created on public.audit_logs(department, created_at desc);

-- ROW LEVEL SECURITY ON ALL NEW TABLES
alter table public.departments enable row level security;
alter table public.faculty enable row level security;
alter table public.courses enable row level security;
alter table public.course_offerings enable row level security;
alter table public.student_enrollments enable row level security;
alter table public.timetable_slots enable row level security;
alter table public.academic_calendar enable row level security;
alter table public.permission_letters enable row level security;
alter table public.permission_students enable row level security;
alter table public.permission_periods enable row level security;
alter table public.notifications enable row level security;
alter table public.audit_logs enable row level security;

-- POLICIES
drop policy if exists departments_read on public.departments;
create policy departments_read on public.departments for select to authenticated
  using (public.staff_role() in ('admin','hod','faculty'));

drop policy if exists faculty_read on public.faculty;
create policy faculty_read on public.faculty for select to authenticated
  using (
    public.staff_role() = 'admin'
    or (public.staff_role() = 'hod' and department = public.staff_department())
    or (public.staff_role() = 'faculty' and faculty_code = public.staff_faculty())
  );

drop policy if exists courses_read on public.courses;
create policy courses_read on public.courses for select to authenticated
  using (public.staff_role() in ('admin','hod','faculty'));

drop policy if exists course_offerings_read on public.course_offerings;
create policy course_offerings_read on public.course_offerings for select to authenticated
  using (
    public.staff_role() in ('admin','hod')
    or (public.staff_role() = 'faculty' and faculty_code = public.staff_faculty())
  );

drop policy if exists student_enrollments_read on public.student_enrollments;
create policy student_enrollments_read on public.student_enrollments for select to authenticated
  using (
    public.staff_role() = 'admin'
    or (public.staff_role() = 'hod' and exists (
      select 1 from public.students s where s.roll = student_enrollments.student_roll and s.department = public.staff_department()
    ))
  );

drop policy if exists timetable_slots_read on public.timetable_slots;
create policy timetable_slots_read on public.timetable_slots for select to authenticated
  using (
    public.staff_role() = 'admin'
    or (public.staff_role() = 'hod' and exists (
      select 1 from public.students s where s.roll = timetable_slots.student_roll and s.department = public.staff_department()
    ))
    or (public.staff_role() = 'faculty' and faculty_id = public.staff_faculty())
  );

drop policy if exists academic_calendar_read on public.academic_calendar;
create policy academic_calendar_read on public.academic_calendar for select to authenticated
  using (public.staff_role() in ('admin','hod','faculty'));

-- Faculty CANNOT read confidential permission_letters
drop policy if exists permission_letters_read on public.permission_letters;
create policy permission_letters_read on public.permission_letters for select to authenticated
  using (
    public.staff_role() = 'admin'
    or (public.staff_role() = 'hod' and department = public.staff_department())
  );

drop policy if exists permission_students_read on public.permission_students;
create policy permission_students_read on public.permission_students for select to authenticated
  using (
    public.staff_role() = 'admin'
    or (public.staff_role() = 'hod' and exists (
      select 1 from public.permission_letters l where l.id = permission_students.letter_id and l.department = public.staff_department()
    ))
  );

-- Faculty ONLY sees permission_periods mapped to their own faculty_id
drop policy if exists permission_periods_read on public.permission_periods;
create policy permission_periods_read on public.permission_periods for select to authenticated
  using (
    public.staff_role() = 'admin'
    or (public.staff_role() = 'faculty' and faculty_id = public.staff_faculty())
    or (public.staff_role() = 'hod' and exists (
      select 1 from public.permission_letters l where l.id = permission_periods.letter_id and l.department = public.staff_department()
    ))
  );

-- Notifications visible ONLY to relevant faculty (or admin for monitoring)
drop policy if exists notifications_read on public.notifications;
create policy notifications_read on public.notifications for select to authenticated
  using (
    public.staff_role() = 'admin'
    or (public.staff_role() = 'faculty' and faculty_id = public.staff_faculty())
    or recipient_profile_id = auth.uid()
  );

drop policy if exists audit_logs_read on public.audit_logs;
create policy audit_logs_read on public.audit_logs for select to authenticated
  using (
    public.staff_role() = 'admin'
    or (public.staff_role() = 'hod' and department = public.staff_department())
  );

-- STRICT PRIVILEGES: No direct client writes; all mutations via checked RPCs.
revoke all on
  public.departments, public.faculty, public.courses, public.course_offerings,
  public.student_enrollments, public.timetable_slots, public.academic_calendar,
  public.permission_letters, public.permission_students, public.permission_periods,
  public.notifications, public.audit_logs
from anon, authenticated;

grant select on
  public.departments, public.faculty, public.courses, public.course_offerings,
  public.student_enrollments, public.timetable_slots, public.academic_calendar,
  public.permission_letters, public.permission_students, public.permission_periods,
  public.notifications, public.audit_logs
to authenticated;

-- TRANSACTIONAL RPC: PUBLISH PERMISSION V2
create or replace function public.publish_permission_v2(
  payload jsonb,
  file_path text default null,
  file_sha256 text default null,
  min_overlap_minutes int default 1
) returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  p public.profiles%rowtype;
  lid uuid;
  r text[];
  sd date;
  ed date;
  st time;
  et time;
  ref_no text;
  ext_mode text;
  affected_faculty record;
begin
  select * into p from public.profiles where id = auth.uid() and is_active = true;
  if p.role is distinct from 'hod' then
    raise exception 'Unauthorized: Only department HODs can publish permissions.';
  end if;

  if coalesce(trim(payload->>'authority'), '') = '' or coalesce(trim(payload->>'reason'), '') = '' then
    raise exception 'Approving authority and reason are required.';
  end if;

  sd := (payload->>'start_date')::date;
  ed := (payload->>'end_date')::date;
  st := (payload->>'start_time')::time;
  et := (payload->>'end_time')::time;
  ref_no := coalesce(trim(payload->>'reference_no'), '');
  ext_mode := coalesce(nullif(trim(payload->>'extraction_mode'), ''), 'manual');

  if sd is null or ed is null or st is null or et is null or ed < sd or ed - sd > 31 or st >= et then
    raise exception 'Invalid permission date or time interval.';
  end if;

  if file_sha256 is not null and exists (
    select 1 from public.permission_letters where document_sha256 = file_sha256 and status = 'published'
  ) then
    raise exception 'Duplicate document detected (matching SHA-256 checksum already published).';
  end if;

  select array_agg(distinct upper(trim(v))) into r
  from jsonb_array_elements_text(payload->'rolls') as t(v)
  where trim(v) <> '';

  if coalesce(cardinality(r), 0) = 0 or cardinality(r) > 2000 then
    raise exception 'Provide between 1 and 2000 valid roll numbers.';
  end if;

  if exists (
    select 1 from unnest(r) x
    where not exists (
      select 1 from public.students s where s.roll = x and s.department = p.department
    )
  ) then
    raise exception 'One or more roll numbers do not belong to your authorized department (%).', p.department;
  end if;

  if file_path is not null and not exists (
    select 1 from storage.objects o
    where o.bucket_id = 'permission-letters'
      and o.name = file_path
      and split_part(o.name, '/', 1) = auth.uid()::text
  ) then
    raise exception 'Uploaded document reference is invalid or unauthorized.';
  end if;

  insert into public.permission_letters (
    reference_no, department, authority, approval_date, start_date, end_date,
    start_time, end_time, reason, document_path, document_sha256, extraction_mode,
    status, verified_by, verified_at, created_by
  ) values (
    ref_no, p.department, trim(payload->>'authority'), (payload->>'approval_date')::date,
    sd, ed, st, et, trim(payload->>'reason'), file_path, file_sha256, ext_mode,
    'published', p.id, now(), p.id
  ) returning id into lid;

  insert into public.permission_students (letter_id, student_roll)
  select lid, x from unnest(r) x;

  -- Deterministic individual CYF matching with holiday exclusion and overlap threshold
  insert into public.permission_periods (
    letter_id, student_roll, faculty_id, faculty_name, course_code, course_name,
    date, period, start_time, end_time, overlap_minutes, period_minutes, status
  )
  select distinct on (ts.student_roll, ts.faculty_id, ts.course_name, g.dt, ts.start_time, ts.end_time)
    lid, ts.student_roll, ts.faculty_id, ts.faculty_name, ts.course_code, ts.course_name,
    g.dt::date, ts.period, ts.start_time, ts.end_time,
    greatest(1, extract(epoch from (least(et, ts.end_time) - greatest(st, ts.start_time)))::int / 60),
    greatest(1, extract(epoch from (ts.end_time - ts.start_time))::int / 60),
    'published'
  from public.timetable_slots ts
  cross join generate_series(sd::timestamp, ed::timestamp, interval '1 day') g(dt)
  where ts.student_roll = any(r)
    and ts.weekday = extract(dow from g.dt)
    and g.dt::date between ts.valid_from and ts.valid_to
    and st < ts.end_time
    and et > ts.start_time
    and extract(epoch from (least(et, ts.end_time) - greatest(st, ts.start_time))) / 60 >= greatest(1, min_overlap_minutes)
    and not exists (
      select 1 from public.academic_calendar ac
      where ac.date = g.dt::date and ac.is_holiday = true
        and (ac.department = 'ALL' or ac.department = p.department)
    );

  if exists (
    select 1 from unnest(r) x
    where not exists (
      select 1 from public.permission_periods pp where pp.letter_id = lid and pp.student_roll = x
    )
  ) then
    raise exception 'One or more listed students have no matching scheduled classes in this window.';
  end if;

  -- Notify each affected faculty member
  for affected_faculty in
    select faculty_id, count(distinct student_roll) as student_cnt, count(*) as period_cnt
    from public.permission_periods
    where letter_id = lid
    group by faculty_id
  loop
    insert into public.notifications (faculty_id, letter_id, type, title, message)
    values (
      affected_faculty.faculty_id,
      lid,
      'permission_published',
      'New Approved Attendance Permission',
      format('%s student(s) across %s class period(s) have HOD-verified permission (%s to %s).',
        affected_faculty.student_cnt, affected_faculty.period_cnt, sd, ed)
    );
  end loop;

  insert into public.audit_logs (actor_id, actor_name, actor_role, department, action, entity_type, entity_id, detail)
  values (p.id, p.name, p.role, p.department, 'Published', 'permission_letter', lid::text,
    format('Published permission %s (%s students)', coalesce(nullif(ref_no,''), lid::text), cardinality(r)));

  return lid;
end $$;

-- TRANSACTIONAL RPC: REVOKE PERMISSION V2
create or replace function public.revoke_permission_v2(
  letter_uuid uuid,
  reason_text text default 'Revoked by HOD'
) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  p public.profiles%rowtype;
  fid text;
begin
  select * into p from public.profiles where id = auth.uid() and is_active = true;
  if p.role is distinct from 'hod' then
    raise exception 'Unauthorized: Only department HODs can revoke permissions.';
  end if;

  update public.permission_letters
  set status = 'revoked', revoked_by = p.id, revoked_at = now(), revocation_reason = reason_text
  where id = letter_uuid and department = p.department and status = 'published';

  if not found then
    raise exception 'Permission letter not found in your department or already revoked.';
  end if;

  update public.permission_periods set status = 'revoked' where letter_id = letter_uuid;

  for fid in select distinct faculty_id from public.permission_periods where letter_id = letter_uuid loop
    insert into public.notifications (faculty_id, letter_id, type, title, message)
    values (fid, letter_uuid, 'permission_revoked', 'Attendance Permission Revoked',
      format('An HOD-verified permission affecting your classes has been revoked. Reason: %s', reason_text));
  end loop;

  insert into public.audit_logs (actor_id, actor_name, actor_role, department, action, entity_type, entity_id, detail)
  values (p.id, p.name, p.role, p.department, 'Revoked', 'permission_letter', letter_uuid::text, reason_text);
end $$;

-- FACULTY READ RECEIPT RPC
create or replace function public.acknowledge_permission_period(period_uuid uuid) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare p public.profiles%rowtype;
begin
  select * into p from public.profiles where id = auth.uid() and is_active = true;
  if p.role is distinct from 'faculty' then raise exception 'Faculty only.'; end if;
  update public.permission_periods
  set acknowledged_at = now()
  where id = period_uuid and faculty_id = p.faculty_id and acknowledged_at is null;
end $$;

-- NOTIFICATION READ RPC
create or replace function public.mark_notification_read(notification_uuid uuid) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare p public.profiles%rowtype;
begin
  select * into p from public.profiles where id = auth.uid() and is_active = true;
  update public.notifications
  set is_read = true, read_at = now()
  where id = notification_uuid
    and (faculty_id = p.faculty_id or recipient_profile_id = auth.uid());
end $$;

-- GRANT EXECUTE ON NEW RPCs
revoke execute on function
  public.publish_permission_v2(jsonb,text,text,int),
  public.revoke_permission_v2(uuid,text),
  public.acknowledge_permission_period(uuid),
  public.mark_notification_read(uuid)
from public, anon;

grant execute on function
  public.publish_permission_v2(jsonb,text,text,int),
  public.revoke_permission_v2(uuid,text),
  public.acknowledge_permission_period(uuid),
  public.mark_notification_read(uuid)
to authenticated;

-- ENABLE REALTIME FOR PERMISSION PERIODS AND NOTIFICATIONS
do $$
begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'permission_periods') then
    alter publication supabase_realtime add table public.permission_periods;
  end if;
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'notifications') then
    alter publication supabase_realtime add table public.notifications;
  end if;
end $$;
