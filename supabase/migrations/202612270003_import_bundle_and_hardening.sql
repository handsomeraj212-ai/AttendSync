-- AttendSync AI V3 — Transactional Academic Bundle Import & Admin CRUD RPCs
-- Safe incremental migration on top of 202612270001 and 202612270002.

-- Allow Admin to read all staff profiles for Staff Management (HOD/Faculty still self-only)
drop policy if exists profile_self on public.profiles;
create policy profile_self on public.profiles for select to authenticated
  using (id = auth.uid() or public.staff_role() = 'admin');

-- Admin RPC: Transactional bulk academic bundle import
create or replace function public.import_academic_bundle(payload jsonb) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  p public.profiles%rowtype;
  dept_cnt int := 0;
  fac_cnt int := 0;
  stu_cnt int := 0;
  course_cnt int := 0;
  slot_cnt int := 0;
  hol_cnt int := 0;
begin
  select * into p from public.profiles where id = auth.uid() and is_active = true;
  if p.role is distinct from 'admin' then
    raise exception 'Unauthorized: Admin role required for academic data import.';
  end if;

  if jsonb_typeof(payload->'departments') = 'array' then
    insert into public.departments (code, name)
    select upper(trim(code)), trim(name)
    from jsonb_to_recordset(payload->'departments') as x(code text, name text)
    where trim(code) <> '' and trim(name) <> ''
    on conflict (code) do update set name = excluded.name, updated_at = now();
    get diagnostics dept_cnt = row_count;
  end if;

  if jsonb_typeof(payload->'faculty') = 'array' then
    insert into public.faculty (faculty_code, name, department, designation, email, is_active)
    select upper(trim(faculty_id)), trim(name), upper(trim(department)),
           coalesce(nullif(trim(designation), ''), 'Assistant Professor'),
           nullif(trim(email), ''), true
    from jsonb_to_recordset(payload->'faculty') as x(
      faculty_id text, name text, department text, designation text, email text
    )
    where trim(faculty_id) <> '' and trim(name) <> '' and trim(department) <> ''
    on conflict (faculty_code) do update set
      name = excluded.name,
      department = excluded.department,
      designation = excluded.designation,
      email = coalesce(excluded.email, public.faculty.email),
      updated_at = now();
    get diagnostics fac_cnt = row_count;
  end if;

  if jsonb_typeof(payload->'students') = 'array' then
    insert into public.students (roll, name, department, semester, section, status)
    select upper(trim(roll)), trim(name), upper(trim(department)),
           coalesce(semester, 5), coalesce(nullif(trim(section), ''), 'A'), 'active'
    from jsonb_to_recordset(payload->'students') as x(
      roll text, name text, department text, semester int, section text
    )
    where trim(roll) <> '' and trim(name) <> '' and trim(department) <> ''
    on conflict (roll) do update set
      name = excluded.name,
      department = excluded.department,
      semester = excluded.semester,
      section = excluded.section;
    get diagnostics stu_cnt = row_count;
  end if;

  if jsonb_typeof(payload->'courses') = 'array' then
    insert into public.courses (code, title, department, credits, semester)
    select upper(trim(code)), trim(title), upper(trim(department)),
           coalesce(credits, 3), coalesce(semester, 5)
    from jsonb_to_recordset(payload->'courses') as x(
      code text, title text, department text, credits int, semester int
    )
    where trim(code) <> '' and trim(title) <> '' and trim(department) <> ''
    on conflict (code) do update set
      title = excluded.title,
      department = excluded.department,
      credits = excluded.credits,
      semester = excluded.semester;
    get diagnostics course_cnt = row_count;
  end if;

  if jsonb_typeof(payload->'slots') = 'array' then
    insert into public.timetable_slots (
      id, student_roll, faculty_id, faculty_name, course_code, course_name,
      weekday, period, start_time, end_time, room, valid_from, valid_to
    )
    select
      trim(id), upper(trim(roll)), upper(trim(faculty_id)), trim(faculty_name),
      coalesce(nullif(trim(course_code), ''), upper(left(regexp_replace(course, '[^A-Za-z0-9]', '', 'g'), 8))),
      trim(course), weekday, trim(period), start_time::time, end_time::time,
      coalesce(nullif(trim(room), ''), 'Academic Block'), valid_from::date, valid_to::date
    from jsonb_to_recordset(payload->'slots') as x(
      id text, roll text, faculty_id text, faculty_name text, course text, course_code text,
      weekday int, period text, start_time text, end_time text, room text, valid_from text, valid_to text
    )
    on conflict (id) do update set
      student_roll = excluded.student_roll,
      faculty_id = excluded.faculty_id,
      faculty_name = excluded.faculty_name,
      course_code = excluded.course_code,
      course_name = excluded.course_name,
      weekday = excluded.weekday,
      period = excluded.period,
      start_time = excluded.start_time,
      end_time = excluded.end_time,
      room = excluded.room,
      valid_from = excluded.valid_from,
      valid_to = excluded.valid_to;
    get diagnostics slot_cnt = row_count;
  end if;

  if jsonb_typeof(payload->'holidays') = 'array' then
    insert into public.academic_calendar (date, title, event_type, department, is_holiday)
    select date::date, coalesce(nullif(trim(title), ''), 'University Holiday'), 'holiday',
           coalesce(nullif(upper(trim(department)), ''), 'ALL'), true
    from jsonb_to_recordset(payload->'holidays') as x(date text, title text, department text)
    on conflict (date) do update set title = excluded.title, department = excluded.department, is_holiday = true;
    get diagnostics hol_cnt = row_count;
  end if;

  insert into public.audit_logs (actor_id, actor_name, actor_role, department, action, entity_type, detail)
  values (
    p.id, p.name, p.role, 'ALL', 'Imported', 'academic_data',
    format('Bundle import: %s depts, %s faculty, %s students, %s courses, %s slots, %s holidays',
      dept_cnt, fac_cnt, stu_cnt, course_cnt, slot_cnt, hol_cnt)
  );

  return jsonb_build_object(
    'departments', dept_cnt,
    'faculty', fac_cnt,
    'students', stu_cnt,
    'courses', course_cnt,
    'slots', slot_cnt,
    'holidays', hol_cnt
  );
end $$;

-- Admin RPC: Upsert single department
create or replace function public.admin_upsert_department(p_code text, p_name text) returns void
language plpgsql security definer set search_path = '' as $$
declare p public.profiles%rowtype;
begin
  select * into p from public.profiles where id = auth.uid() and is_active = true;
  if p.role is distinct from 'admin' then raise exception 'Admin only.'; end if;
  insert into public.departments (code, name) values (upper(trim(p_code)), trim(p_name))
  on conflict (code) do update set name = excluded.name, updated_at = now();
  insert into public.audit_logs (actor_id, actor_name, actor_role, department, action, entity_type, detail)
  values (p.id, p.name, p.role, 'ALL', 'Added Department', 'department', upper(trim(p_code)) || ' — ' || trim(p_name));
end $$;

-- Admin RPC: Upsert single student
create or replace function public.admin_upsert_student(
  p_roll text, p_name text, p_department text, p_semester int default 5, p_section text default 'A'
) returns void
language plpgsql security definer set search_path = '' as $$
declare p public.profiles%rowtype;
begin
  select * into p from public.profiles where id = auth.uid() and is_active = true;
  if p.role is distinct from 'admin' then raise exception 'Admin only.'; end if;
  insert into public.students (roll, name, department, semester, section, status)
  values (upper(trim(p_roll)), trim(p_name), upper(trim(p_department)), coalesce(p_semester, 5), coalesce(nullif(trim(p_section),''), 'A'), 'active')
  on conflict (roll) do update set name = excluded.name, department = excluded.department, semester = excluded.semester, section = excluded.section;
  insert into public.audit_logs (actor_id, actor_name, actor_role, department, action, entity_type, detail)
  values (p.id, p.name, p.role, upper(trim(p_department)), 'Added Student', 'student', upper(trim(p_roll)) || ' (' || trim(p_name) || ')');
end $$;

-- Admin RPC: Upsert / remove academic calendar date
create or replace function public.admin_upsert_calendar(
  p_date date, p_title text, p_event_type text default 'holiday', p_department text default 'ALL', p_is_holiday boolean default true
) returns void
language plpgsql security definer set search_path = '' as $$
declare p public.profiles%rowtype;
begin
  select * into p from public.profiles where id = auth.uid() and is_active = true;
  if p.role is distinct from 'admin' then raise exception 'Admin only.'; end if;
  insert into public.academic_calendar (date, title, event_type, department, is_holiday)
  values (p_date, trim(p_title), p_event_type, upper(trim(p_department)), p_is_holiday)
  on conflict (date) do update set title = excluded.title, event_type = excluded.event_type, department = excluded.department, is_holiday = excluded.is_holiday;
end $$;

create or replace function public.admin_delete_calendar(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare p public.profiles%rowtype;
begin
  select * into p from public.profiles where id = auth.uid() and is_active = true;
  if p.role is distinct from 'admin' then raise exception 'Admin only.'; end if;
  delete from public.academic_calendar where id = p_id;
end $$;

revoke execute on function
  public.import_academic_bundle(jsonb),
  public.admin_upsert_department(text,text),
  public.admin_upsert_student(text,text,text,int,text),
  public.admin_upsert_calendar(date,text,text,text,boolean),
  public.admin_delete_calendar(uuid)
from public, anon;

grant execute on function
  public.import_academic_bundle(jsonb),
  public.admin_upsert_department(text,text),
  public.admin_upsert_student(text,text,text,int,text),
  public.admin_upsert_calendar(date,text,text,text,boolean),
  public.admin_delete_calendar(uuid)
to authenticated;
