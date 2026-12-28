-- Run in a new Supabase project. All public data is protected by RLS.
create table public.profiles(id uuid primary key references auth.users(id) on delete cascade,name text not null,role text not null check(role in ('admin','hod','faculty')),department text not null,faculty_id text,check(role<>'faculty' or faculty_id is not null));
create table public.students(roll text primary key,name text not null,department text not null);
create table public.slots(id text primary key,roll text not null references public.students(roll),faculty_id text not null,faculty_name text not null,course text not null,weekday int not null check(weekday between 0 and 6),start_time time not null,end_time time not null,period text not null,valid_from date not null,valid_to date not null,check(start_time<end_time),check(valid_from<=valid_to),unique(roll,faculty_id,course,weekday,start_time,end_time,valid_from,valid_to));
create table public.holidays(date date primary key);
create table public.letters(id uuid primary key default gen_random_uuid(),department text not null,authority text not null,approval_date date not null,start_date date not null,end_date date not null,start_time time not null,end_time time not null,reason text not null,rolls text[] not null,created_by uuid not null references public.profiles(id),created_at timestamptz default now() not null,path text unique,status text default 'published' not null check(status in ('published','revoked')),check(end_date>=start_date and end_date-start_date<=31),check(start_time<end_time));
create table public.assignments(id uuid primary key default gen_random_uuid(),letter_id uuid not null references public.letters(id),roll text not null references public.students(roll),faculty_id text not null,faculty_name text not null,course text not null,date date not null,start_time time not null,end_time time not null,period text not null,reason text not null default 'Approved permission',status text default 'published' not null check(status in ('published','revoked')),unique(letter_id,roll,faculty_id,course,date,start_time,end_time));
create table public.audit(id uuid primary key default gen_random_uuid(),actor text not null,department text not null,action text not null,detail text not null,created_at timestamptz not null default now());
create index slots_roll_day on public.slots(roll,weekday);
create index assignment_faculty_date on public.assignments(faculty_id,date);
create index assignment_letter on public.assignments(letter_id);
create or replace function public.staff_role() returns text language sql stable security definer set search_path='' as $$select role from public.profiles where id=auth.uid()$$;
create or replace function public.staff_department() returns text language sql stable security definer set search_path='' as $$select department from public.profiles where id=auth.uid()$$;
create or replace function public.staff_faculty() returns text language sql stable security definer set search_path='' as $$select faculty_id from public.profiles where id=auth.uid()$$;
alter table public.profiles enable row level security;
alter table public.students enable row level security;
alter table public.slots enable row level security;
alter table public.holidays enable row level security;
alter table public.letters enable row level security;
alter table public.assignments enable row level security;
alter table public.audit enable row level security;
create policy profile_self on public.profiles for select to authenticated using(id=auth.uid());
create policy students_staff on public.students for select to authenticated using(public.staff_role()='admin' or (public.staff_role()='hod' and department=public.staff_department()));
create policy slots_staff on public.slots for select to authenticated using(public.staff_role()='admin' or (public.staff_role()='hod' and exists(select 1 from public.students s where s.roll=slots.roll and s.department=public.staff_department())));
create policy holidays_staff on public.holidays for select to authenticated using(public.staff_role() in ('admin','hod'));
create policy letters_staff on public.letters for select to authenticated using(public.staff_role()='admin' or (public.staff_role()='hod' and department=public.staff_department()));
create policy assignments_staff on public.assignments for select to authenticated using(public.staff_role()='admin' or (public.staff_role()='faculty' and faculty_id=public.staff_faculty()) or (public.staff_role()='hod' and exists(select 1 from public.letters l where l.id=assignments.letter_id and l.department=public.staff_department())));
create policy audit_staff on public.audit for select to authenticated using(public.staff_role()='admin' or(public.staff_role()='hod' and department=public.staff_department()));
-- No direct writes for clients; all mutations via checked RPCs. Profiles provisioned out of band.
revoke all on public.profiles,public.students,public.slots,public.holidays,public.letters,public.assignments,public.audit from anon,authenticated;
grant select on public.profiles,public.students,public.slots,public.holidays,public.letters,public.assignments,public.audit to authenticated;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values('permission-letters','permission-letters',false,8388608,array['application/pdf','image/png','image/jpeg']) on conflict(id) do nothing;
create policy hod_upload on storage.objects for insert to authenticated with check(bucket_id='permission-letters' and public.staff_role()='hod' and (storage.foldername(name))[1]=auth.uid()::text);
create policy hod_read_own on storage.objects for select to authenticated using(bucket_id='permission-letters' and public.staff_role()='hod' and (storage.foldername(name))[1]=auth.uid()::text);

create or replace function public.publish_permission(d jsonb,file_path text default null) returns uuid language plpgsql security definer set search_path='' as $$
declare p public.profiles%rowtype; lid uuid; r text[]; sd date; ed date; st time; et time;
begin
 select * into p from public.profiles where id=auth.uid();
 if p.role is distinct from 'hod' then raise exception 'HOD only'; end if;
 if coalesce(trim(d->>'authority'),'')='' or coalesce(trim(d->>'reason'),'')='' then raise exception 'Missing required fields'; end if;
 sd:=(d->>'start_date')::date; ed:=(d->>'end_date')::date; st:=(d->>'start_time')::time; et:=(d->>'end_time')::time;
 if sd is null or ed is null or st is null or et is null or ed<sd or ed-sd>31 or st>=et then raise exception 'Invalid duration'; end if;
 select array_agg(distinct upper(trim(v))) into r from jsonb_array_elements_text(d->'rolls') as t(v) where trim(v)<>'';
 if coalesce(cardinality(r),0)=0 or cardinality(r)>2000 then raise exception 'Invalid roll list'; end if;
 if exists(select 1 from unnest(r) x where not exists(select 1 from public.students s where s.roll=x and s.department=p.department)) then raise exception 'Unknown or out-of-department student'; end if;
 if file_path is not null and not exists(select 1 from storage.objects o where o.bucket_id='permission-letters' and o.name=file_path and split_part(o.name,'/',1)=auth.uid()::text) then raise exception 'Invalid file'; end if;
 insert into public.letters(department,authority,approval_date,start_date,end_date,start_time,end_time,reason,rolls,created_by,path)
 values(p.department,d->>'authority',(d->>'approval_date')::date,sd,ed,st,et,d->>'reason',r,p.id,file_path) returning id into lid;
 insert into public.assignments(letter_id,roll,faculty_id,faculty_name,course,date,start_time,end_time,period)
 select distinct on (s.roll,s.faculty_id,s.course,g.dt,s.start_time,s.end_time) lid,s.roll,s.faculty_id,s.faculty_name,s.course,g.dt::date,s.start_time,s.end_time,s.period
 from public.slots s cross join generate_series(sd::timestamp,ed::timestamp,interval '1 day') g(dt)
 where s.roll=any(r) and s.weekday=extract(dow from g.dt) and g.dt::date between s.valid_from and s.valid_to and st<s.end_time and et>s.start_time and not exists(select 1 from public.holidays h where h.date=g.dt::date);
 if exists(select 1 from unnest(r) x where not exists(select 1 from public.assignments a where a.letter_id=lid and a.roll=x)) then raise exception 'One or more students have no matching class'; end if;
 insert into public.audit(actor,department,action,detail) values(p.name,p.department,'Published',lid::text);
 return lid;
end $$;
create or replace function public.revoke_permission(letter uuid) returns void language plpgsql security definer set search_path='' as $$
declare p public.profiles%rowtype;
begin
 select * into p from public.profiles where id=auth.uid();
 if p.role is distinct from 'hod' then raise exception 'HOD only'; end if;
 update public.letters set status='revoked' where id=letter and department=p.department and status='published';
 if not found then raise exception 'Permission not found or already revoked'; end if;
 update public.assignments set status='revoked' where letter_id=letter;
 insert into public.audit(actor,department,action,detail) values(p.name,p.department,'Revoked',letter::text);
end $$;
create or replace function public.import_academic_data(student_rows jsonb,slot_rows jsonb,holiday_rows jsonb) returns void language plpgsql security definer set search_path='' as $$
declare p public.profiles%rowtype;
begin
 select * into p from public.profiles where id=auth.uid();
 if p.role is distinct from 'admin' then raise exception 'Admin only'; end if;
 insert into public.students(roll,name,department) select upper(trim(roll)),name,department from jsonb_to_recordset(student_rows) as x(roll text,name text,department text) where trim(roll)<>'' and trim(name)<>'' and trim(department)<>'' on conflict(roll) do update set name=excluded.name,department=excluded.department;
 insert into public.slots(id,roll,faculty_id,faculty_name,course,weekday,start_time,end_time,period,valid_from,valid_to) select id,roll,faculty_id,faculty_name,course,weekday,start_time,end_time,period,valid_from,valid_to from jsonb_to_recordset(slot_rows) as x(id text,roll text,faculty_id text,faculty_name text,course text,weekday int,start_time time,end_time time,period text,valid_from date,valid_to date) on conflict(id) do update set roll=excluded.roll,faculty_id=excluded.faculty_id,faculty_name=excluded.faculty_name,course=excluded.course,weekday=excluded.weekday,start_time=excluded.start_time,end_time=excluded.end_time,period=excluded.period,valid_from=excluded.valid_from,valid_to=excluded.valid_to;
 insert into public.holidays(date) select v::date from jsonb_array_elements_text(holiday_rows) as x(v) on conflict do nothing;
 insert into public.audit(actor,department,action,detail) values(p.name,p.department,'Imported',jsonb_array_length(student_rows)||' students; '||jsonb_array_length(slot_rows)||' slots');
end $$;
revoke execute on function public.staff_role(),public.staff_department(),public.staff_faculty(),public.publish_permission(jsonb,text),public.revoke_permission(uuid),public.import_academic_data(jsonb,jsonb,jsonb) from public,anon;
grant execute on function public.staff_role(),public.staff_department(),public.staff_faculty(),public.publish_permission(jsonb,text),public.revoke_permission(uuid),public.import_academic_data(jsonb,jsonb,jsonb) to authenticated;
alter publication supabase_realtime add table public.assignments;
