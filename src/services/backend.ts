import { createClient } from '@supabase/supabase-js'
import type { AppState, Draft, Profile } from '../types/index.ts'
import { generateSyntheticState } from '../lib/syntheticData.ts'

const env = (import.meta as { env?: Record<string, string | undefined> }).env ?? {}
const url = env.VITE_SUPABASE_URL
const key = env.VITE_SUPABASE_PUBLISHABLE_KEY || env.VITE_SUPABASE_ANON_KEY

export const supabase = url && key ? createClient(url, key) : null

export async function loadProfile(): Promise<Profile> {
  const s = supabase!
  const {
    data: { user },
  } = await s.auth.getUser()
  if (!user) throw new Error('Staff sign-in required.')
  const { data, error } = await s.from('profiles').select('*').eq('id', user.id).single()
  if (error || !data) {
    throw new Error('No authorized staff profile found. Contact your college administrator.')
  }
  return data as Profile
}

async function fetchPaginated(table: string, orderCol: string): Promise<any[]> {
  const s = supabase!
  const list: any[] = []
  for (let offset = 0; ; offset += 500) {
    const { data, error } = await s
      .from(table)
      .select('*')
      .order(orderCol)
      .range(offset, offset + 499)
    if (error) return []
    list.push(...(data || []))
    if (!data || data.length < 500) break
  }
  return list
}

export async function loadState(): Promise<AppState> {
  const base = generateSyntheticState()
  const [
    departments,
    faculty,
    staffProfiles,
    students,
    courses,
    courseOfferings,
    enrollments,
    timetableSlots,
    legacySlots,
    calendar,
    legacyHolidays,
    v2Letters,
    legacyLetters,
    v2Periods,
    legacyAssignments,
    notifications,
    v2Audit,
    legacyAudit,
  ] = await Promise.all([
    fetchPaginated('departments', 'code'),
    fetchPaginated('faculty', 'faculty_code'),
    fetchPaginated('profiles', 'name'),
    fetchPaginated('students', 'roll'),
    fetchPaginated('courses', 'code'),
    fetchPaginated('course_offerings', 'offering_code'),
    fetchPaginated('student_enrollments', 'student_roll'),
    fetchPaginated('timetable_slots', 'id'),
    fetchPaginated('slots', 'id'),
    fetchPaginated('academic_calendar', 'date'),
    fetchPaginated('holidays', 'date'),
    fetchPaginated('permission_letters', 'created_at'),
    fetchPaginated('letters', 'created_at'),
    fetchPaginated('permission_periods', 'date'),
    fetchPaginated('assignments', 'date'),
    fetchPaginated('notifications', 'created_at'),
    fetchPaginated('audit_logs', 'created_at'),
    fetchPaginated('audit', 'created_at'),
  ])

  const normTime = (t: string | null | undefined) => (t ? String(t).slice(0, 5) : '09:00')

  const slots = (timetableSlots.length ? timetableSlots : legacySlots).map((r: any) => ({
    id: r.id,
    roll: r.student_roll || r.roll,
    faculty_id: r.faculty_id,
    faculty_name: r.faculty_name,
    course: r.course_name || r.course,
    course_code: r.course_code || '',
    weekday: Number(r.weekday),
    start_time: normTime(r.start_time),
    end_time: normTime(r.end_time),
    period: r.period,
    room: r.room || 'Academic Block',
    valid_from: r.valid_from,
    valid_to: r.valid_to,
  }))

  const letters = (v2Letters.length ? v2Letters : legacyLetters)
    .map((r: any) => ({
      id: r.id,
      reference_no: r.reference_no || '',
      department: r.department,
      authority: r.authority,
      approval_date: r.approval_date,
      start_date: r.start_date,
      end_date: r.end_date,
      start_time: normTime(r.start_time),
      end_time: normTime(r.end_time),
      reason: r.reason,
      rolls: r.rolls || [],
      status: r.status,
      created_at: r.created_at,
      path: r.document_path || r.path || null,
      document_sha256: r.document_sha256 || null,
      extraction_mode: r.extraction_mode || 'manual',
      created_by: r.created_by,
      revocation_reason: r.revocation_reason,
    }))
    .sort((a: any, b: any) => b.created_at.localeCompare(a.created_at))

  const assignments = (v2Periods.length ? v2Periods : legacyAssignments).map((r: any) => ({
    id: r.id,
    letter_id: r.letter_id,
    roll: r.student_roll || r.roll,
    faculty_id: r.faculty_id,
    faculty_name: r.faculty_name,
    course: r.course_name || r.course,
    course_code: r.course_code || '',
    date: r.date,
    start_time: normTime(r.start_time),
    end_time: normTime(r.end_time),
    period: r.period,
    overlap_minutes: r.overlap_minutes,
    period_minutes: r.period_minutes,
    reason: r.reason || 'Approved permission',
    status: r.status,
    acknowledged_at: r.acknowledged_at || null,
  }))

  const calEvents = calendar.length
    ? calendar
    : legacyHolidays.map((h: any) => ({
        id: `hol-${h.date}`,
        date: h.date,
        title: 'Scheduled Holiday',
        event_type: 'holiday',
        department: 'ALL',
        is_holiday: true,
      }))

  const audit = (v2Audit.length ? v2Audit : legacyAudit)
    .map((a: any) => ({
      id: a.id,
      actor: a.actor_name || a.actor,
      actor_role: a.actor_role,
      department: a.department,
      action: a.action,
      entity_type: a.entity_type,
      entity_id: a.entity_id,
      detail: a.detail,
      created_at: a.created_at,
    }))
    .sort((a: any, b: any) => b.created_at.localeCompare(a.created_at))

  return {
    departments: departments.map((d: any) => ({
      id: d.id,
      code: d.code,
      name: d.name,
      hod_name: 'Department HOD',
      hod_profile_id: d.hod_profile_id,
    })),
    faculty: faculty.map((f: any) => ({
      id: f.id,
      faculty_id: f.faculty_code,
      name: f.name,
      department: f.department,
      designation: f.designation,
      email: f.email || '',
      is_active: f.is_active ?? true,
    })),
    staffProfiles: staffProfiles as Profile[],
    students,
    courses,
    courseOfferings: courseOfferings.map((o: any) => ({
      id: o.id,
      offering_code: o.offering_code,
      course_code: o.course_code || '',
      course_title: o.course_title || o.offering_code,
      faculty_id: o.faculty_code || o.faculty_id || '',
      faculty_name: o.faculty_name || o.faculty_code || '',
      academic_term: o.academic_term || '2026-27 ODD',
      section_code: o.section_code || 'CYF-1',
      valid_from: o.valid_from || '2020-01-01',
      valid_to: o.valid_to || '2099-12-31',
    })),
    enrollments: enrollments.map((e: any) => ({
      id: e.id,
      student_roll: e.student_roll,
      offering_code: e.offering_code || e.course_offering_id,
      course_code: e.course_code || '',
      faculty_id: e.faculty_id || '',
      status: e.status || 'enrolled',
    })),
    slots,
    calendar: calEvents,
    holidays: calEvents.filter((c: any) => c.is_holiday).map((c: any) => c.date),
    letters,
    assignments,
    notifications: notifications.sort((a: any, b: any) => b.created_at.localeCompare(a.created_at)),
    audit,
    settings: base.settings,
  }
}

export async function uploadFile(file: File, profile: Profile): Promise<string> {
  const s = supabase!
  const safeName = file.name.replace(/[^a-zA-Z0-9. _-]/g, '_')
  const path = `${profile.id}/${crypto.randomUUID()}/${safeName}`
  const { error } = await s.storage.from('permission-letters').upload(path, file)
  if (error) throw error
  return path
}

export async function publish(
  d: Draft,
  path: string | null,
  fileSha256: string | null = null,
  minOverlapMinutes = 1
): Promise<void> {
  const s = supabase!
  const v2 = await s.rpc('publish_permission_v2', {
    payload: d,
    file_path: path,
    file_sha256: fileSha256,
    min_overlap_minutes: minOverlapMinutes,
  })
  if (!v2.error) return
  // Fallback to v1 RPC if only initial migration was run
  const v1 = await s.rpc('publish_permission', { d, file_path: path })
  if (v1.error) throw v2.error
}

export async function revoke(id: string, reasonText = 'Revoked by HOD'): Promise<void> {
  const s = supabase!
  const v2 = await s.rpc('revoke_permission_v2', { letter_uuid: id, reason_text: reasonText })
  if (!v2.error) return
  const v1 = await s.rpc('revoke_permission', { letter: id })
  if (v1.error) throw v2.error
}

export async function acknowledgePeriod(periodId: string): Promise<void> {
  if (!supabase) return
  await supabase.rpc('acknowledge_permission_period', { period_uuid: periodId })
}

export async function markNotificationRead(notificationId: string): Promise<void> {
  if (!supabase) return
  await supabase.rpc('mark_notification_read', { notification_uuid: notificationId })
}

export async function getSignedDocumentUrl(filePath: string): Promise<string> {
  const { data, error } = await supabase!.storage
    .from('permission-letters')
    .createSignedUrl(filePath, 60)
  if (error || !data?.signedUrl) throw error || new Error('Unable to generate signed URL.')
  return data.signedUrl
}

export async function importAcademicBundle(payload: {
  departments: any[]
  faculty: any[]
  students: any[]
  courses: any[]
  slots: any[]
  holidays: any[]
}): Promise<void> {
  const s = supabase!
  const v3 = await s.rpc('import_academic_bundle', { payload })
  if (!v3.error) return
  const v1 = await s.rpc('import_academic_data', {
    student_rows: payload.students,
    slot_rows: payload.slots,
    holiday_rows: payload.holidays.map((h: any) => h.date),
  })
  if (v1.error) throw v3.error
}

export async function adminUpsertDepartment(code: string, name: string): Promise<void> {
  if (!supabase) return
  const { error } = await supabase.rpc('admin_upsert_department', { p_code: code, p_name: name })
  if (error) throw error
}

export async function adminUpsertStudent(student: {
  roll: string
  name: string
  department: string
  semester?: number
  section?: string
}): Promise<void> {
  if (!supabase) return
  const { error } = await supabase.rpc('admin_upsert_student', {
    p_roll: student.roll,
    p_name: student.name,
    p_department: student.department,
    p_semester: student.semester ?? 5,
    p_section: student.section ?? 'A',
  })
  if (error) throw error
}

export async function adminUpsertCalendar(ev: {
  date: string
  title: string
  event_type: string
  department: string
  is_holiday: boolean
}): Promise<void> {
  if (!supabase) return
  const { error } = await supabase.rpc('admin_upsert_calendar', {
    p_date: ev.date,
    p_title: ev.title,
    p_event_type: ev.event_type,
    p_department: ev.department,
    p_is_holiday: ev.is_holiday,
  })
  if (error) throw error
}

export async function adminDeleteCalendar(id: string): Promise<void> {
  if (!supabase) return
  const { error } = await supabase.rpc('admin_delete_calendar', { p_id: id })
  if (error) throw error
}

export interface PendingStaffRequest {
  id: string
  user_id: string
  email: string
  full_name: string
  status: 'pending' | 'approved' | 'rejected'
  requested_at: string
}

export async function submitStaffAccessRequest(): Promise<void> {
  if (!supabase) return
  await supabase.rpc('request_staff_access')
}

export async function loadPendingStaffRequests(): Promise<PendingStaffRequest[]> {
  if (!supabase) return []
  const { data, error } = await supabase
    .from('staff_access_requests')
    .select('*')
    .eq('status', 'pending')
    .order('requested_at', { ascending: false })
  if (error) return []
  return (data || []) as PendingStaffRequest[]
}

export async function adminApproveStaffRequest(params: {
  userId: string
  role: 'admin' | 'hod' | 'faculty'
  department: string
  facultyId?: string
  name?: string
}): Promise<void> {
  if (!supabase) return
  const { error } = await supabase.rpc('admin_approve_staff_request', {
    p_user_id: params.userId,
    p_role: params.role,
    p_department: params.department,
    p_faculty_id: params.role === 'faculty' ? (params.facultyId || '') : null,
    p_name: params.name || null,
  })
  if (error) throw error
}
