export type Role = 'admin' | 'hod' | 'faculty'

export type ExtractionMode = 'gemini_ocr' | 'paddle_ocr' | 'pdf_text' | 'manual' | 'synthetic'

export interface Profile {
  id: string
  name: string
  role: Role
  department: string
  faculty_id: string | null
  email?: string
  designation?: string
  is_active?: boolean
}

export interface Department {
  id: string
  code: string
  name: string
  hod_name: string
  hod_profile_id: string | null
}

export interface FacultyMember {
  id: string
  faculty_id: string
  name: string
  department: string
  designation: string
  email: string
  is_active: boolean
}

export interface Student {
  roll: string
  name: string
  department: string
  semester?: number
  section?: string
  email?: string
  status?: 'active' | 'inactive' | 'graduated'
}

export interface Course {
  id: string
  code: string
  title: string
  department: string
  credits: number
  semester: number
}

export interface CourseOffering {
  id: string
  offering_code: string
  course_code: string
  course_title: string
  faculty_id: string
  faculty_name: string
  academic_term: string
  section_code: string
  valid_from: string
  valid_to: string
}

export interface StudentEnrollment {
  id: string
  student_roll: string
  offering_code: string
  course_code: string
  faculty_id: string
  status: 'enrolled' | 'dropped'
}

export interface Slot {
  id: string
  roll: string
  faculty_id: string
  faculty_name: string
  course: string
  course_code?: string
  weekday: number // 0 = Sunday .. 6 = Saturday
  start_time: string // HH:MM
  end_time: string // HH:MM
  period: string
  room?: string
  valid_from: string // YYYY-MM-DD
  valid_to: string // YYYY-MM-DD
}

export interface CalendarEvent {
  id: string
  date: string
  title: string
  event_type: 'holiday' | 'exam' | 'working_day' | 'event'
  department: string // 'ALL' or department code
  is_holiday: boolean
}

export interface Draft {
  reference_no?: string
  authority: string
  approval_date: string
  start_date: string
  end_date: string
  start_time: string
  end_time: string
  reason: string
  department?: string
  rolls: string[]
  extraction_mode?: ExtractionMode
  document_sha256?: string | null
}

export interface Letter extends Draft {
  id: string
  reference_no: string
  department: string
  status: 'draft' | 'published' | 'revoked' | 'expired'
  created_at: string
  path: string | null
  document_sha256?: string | null
  extraction_mode?: ExtractionMode
  created_by: string
  verified_by?: string
  verified_at?: string
  revoked_at?: string
  revocation_reason?: string
}

export interface Assignment {
  id: string
  letter_id: string
  roll: string
  faculty_id: string
  faculty_name: string
  course: string
  course_code?: string
  date: string
  start_time: string
  end_time: string
  period: string
  reason: string
  overlap_minutes?: number
  period_minutes?: number
  status: 'published' | 'revoked' | 'expired'
  acknowledged_at?: string | null
}

export interface NotificationItem {
  id: string
  faculty_id: string
  letter_id: string | null
  type: 'permission_published' | 'permission_revoked' | 'permission_modified' | 'upcoming_period'
  title: string
  message: string
  is_read: boolean
  read_at: string | null
  created_at: string
}

export interface Audit {
  id: string
  actor: string
  actor_role?: Role | 'system'
  department?: string
  action: string
  entity_type?: string
  entity_id?: string
  detail: string
  created_at: string
}

export interface SystemSettings {
  minOverlapMinutes: number // Configurable partial-period eligibility threshold (default 1 = any overlap)
  maxPermissionDays: number // Max calendar days per letter (default 32)
  localOcrUrl: string // Local PaddleOCR server endpoint
  darkMode: boolean
  notifyOnPublish: boolean
  notifyOnRevoke: boolean
}

export interface AppState {
  departments: Department[]
  faculty: FacultyMember[]
  staffProfiles: Profile[]
  students: Student[]
  courses: Course[]
  courseOfferings: CourseOffering[]
  enrollments: StudentEnrollment[]
  slots: Slot[]
  calendar: CalendarEvent[]
  holidays: string[] // Convenience array synced with calendar holidays
  letters: Letter[]
  assignments: Assignment[]
  notifications: NotificationItem[]
  audit: Audit[]
  settings: SystemSettings
}

export interface OcrExtractionResult {
  mode: ExtractionMode
  confidence: number
  rawText: string
  fields: Partial<Draft>
  uncertainFields: string[]
  warnings: string[]
  fileHash: string | null
}

export interface TimetableConflict {
  roll: string
  weekday: number
  slotA: Slot
  slotB: Slot
}

export interface MappingPolicy {
  minOverlapMinutes?: number
  department?: string
}

export interface OverlapWarning {
  roll: string
  date: string
  period: string
  existingLetterId: string
  existingReason: string
}
