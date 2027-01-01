-- AttendSync AI — Pending Staff Access Requests & One-Click Admin Approval
-- Safe incremental migration on top of 202612270003.

create table if not exists public.staff_access_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references auth.users(id) on delete cascade,
  email text not null,
  full_name text not null,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  requested_at timestamptz not null default now(),
  reviewed_at timestamptz,
  reviewed_by uuid references public.profiles(id) on delete set null
);

alter table public.staff_access_requests enable row level security;

drop policy if exists access_requests_read on public.staff_access_requests;
create policy access_requests_read on public.staff_access_requests for select to authenticated
  using (user_id = auth.uid() or public.staff_role() = 'admin');

revoke all on public.staff_access_requests from anon, authenticated;
grant select on public.staff_access_requests to authenticated;

-- Authenticated user submits their own pending access request (never grants access)
create or replace function public.request_staff_access() returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  u auth.users%rowtype;
begin
  if auth.uid() is null then
    raise exception 'Authentication required.';
  end if;
  select * into u from auth.users where id = auth.uid();
  if not found then
    raise exception 'User not found.';
  end if;
  insert into public.staff_access_requests (user_id, email, full_name, status, requested_at)
  values (
    u.id,
    coalesce(u.email, ''),
    coalesce(u.raw_user_meta_data->>'full_name', split_part(coalesce(u.email, 'Staff'), '@', 1)),
    'pending',
    now()
  )
  on conflict (user_id) do update set
    email = excluded.email,
    full_name = excluded.full_name,
    status = case when public.staff_access_requests.status = 'approved' then 'approved' else 'pending' end;
end $$;

-- Admin-only RPC: Approve a pending request and assign role in public.profiles
create or replace function public.admin_approve_staff_request(
  p_user_id uuid,
  p_role text,
  p_department text,
  p_faculty_id text default null,
  p_name text default null
) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  admin_p public.profiles%rowtype;
  req public.staff_access_requests%rowtype;
  final_name text;
  final_fac text;
begin
  select * into admin_p from public.profiles where id = auth.uid() and is_active = true;
  if admin_p.role is distinct from 'admin' then
    raise exception 'Unauthorized: Admin role required.';
  end if;
  if p_role not in ('admin', 'hod', 'faculty') then
    raise exception 'Invalid role: must be admin, hod, or faculty.';
  end if;
  if p_role = 'faculty' and coalesce(trim(p_faculty_id), '') = '' then
    raise exception 'Faculty ID (e.g. F01) is required for faculty role.';
  end if;

  select * into req from public.staff_access_requests where user_id = p_user_id;
  if not found then
    raise exception 'Access request not found.';
  end if;

  final_name := coalesce(nullif(trim(p_name), ''), req.full_name, req.email);
  final_fac := case when p_role = 'faculty' then upper(trim(p_faculty_id)) else null end;

  insert into public.profiles (id, name, role, department, faculty_id, email, is_active)
  values (p_user_id, final_name, p_role, upper(trim(p_department)), final_fac, req.email, true)
  on conflict (id) do update set
    name = excluded.name,
    role = excluded.role,
    department = excluded.department,
    faculty_id = excluded.faculty_id,
    email = excluded.email,
    is_active = true,
    updated_at = now();

  update public.staff_access_requests
  set status = 'approved', reviewed_at = now(), reviewed_by = admin_p.id
  where user_id = p_user_id;

  insert into public.audit_logs (actor_id, actor_name, actor_role, department, action, entity_type, entity_id, detail)
  values (
    admin_p.id, admin_p.name, admin_p.role, upper(trim(p_department)),
    'Approved Staff', 'profile', p_user_id::text,
    format('Assigned %s role (%s%s) to %s', p_role, upper(trim(p_department)),
      case when final_fac is not null then ' / ' || final_fac else '' end, req.email)
  );
end $$;

revoke execute on function
  public.request_staff_access(),
  public.admin_approve_staff_request(uuid, text, text, text, text)
from public, anon;

grant execute on function
  public.request_staff_access(),
  public.admin_approve_staff_request(uuid, text, text, text, text)
to authenticated;
