import * as XLSX from 'xlsx'
import type {
  AppState,
  CalendarEvent,
  Course,
  CourseOffering,
  Department,
  FacultyMember,
  Slot,
  Student,
  StudentEnrollment,
} from '../types/index.ts'
import { validDate, validTime } from './cyfEngine.ts'

export type ImportEntityType =
  | 'Combined'
  | 'Students'
  | 'Departments'
  | 'Faculty'
  | 'Courses'
  | 'CourseOfferings'
  | 'StudentEnrollments'
  | 'CYF'
  | 'Holidays'

export interface ImportValidationError {
  sheet: string
  row: number
  field: string
  value: string
  message: string
}

export interface ParsedWorkbookResult {
  departments: Department[]
  faculty: FacultyMember[]
  students: Student[]
  courses: Course[]
  courseOfferings: CourseOffering[]
  enrollments: StudentEnrollment[]
  slots: Slot[]
  holidays: CalendarEvent[]
  errors: ImportValidationError[]
  warnings: string[]
  totalRowsScanned: number
  duplicateCount: number
}

export function exportWorkbook(sheets: Record<string, object[]>, filename: string): void {
  const wb = XLSX.utils.book_new()
  for (const [name, rows] of Object.entries(sheets)) {
    const safeRows = rows.length ? rows : [{ note: 'No records' }]
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(safeRows), name.slice(0, 31))
  }
  XLSX.writeFile(wb, filename)
}

export function downloadTemplate(entity: ImportEntityType, state: AppState): void {
  const sheets: Record<string, object[]> = {}

  if (entity === 'Combined' || entity === 'Students') {
    sheets.Students = state.students.slice(0, 5).map((s) => ({
      roll: s.roll,
      name: s.name,
      department: s.department,
      semester: s.semester ?? 5,
      section: s.section ?? 'A',
    }))
  }
  if (entity === 'Combined' || entity === 'Departments') {
    sheets.Departments = state.departments.map((d) => ({
      code: d.code,
      name: d.name,
      hod_name: d.hod_name,
    }))
  }
  if (entity === 'Combined' || entity === 'Faculty') {
    sheets.Faculty = state.faculty.slice(0, 5).map((f) => ({
      faculty_id: f.faculty_id,
      name: f.name,
      department: f.department,
      designation: f.designation,
      email: f.email,
    }))
  }
  if (entity === 'Combined' || entity === 'Courses') {
    sheets.Courses = state.courses.slice(0, 5).map((c) => ({
      code: c.code,
      title: c.title,
      department: c.department,
      credits: c.credits,
      semester: c.semester,
    }))
  }
  if (entity === 'Combined' || entity === 'CourseOfferings') {
    sheets.CourseOfferings = state.courseOfferings.slice(0, 5).map((o) => ({
      offering_code: o.offering_code,
      course_code: o.course_code,
      faculty_id: o.faculty_id,
      academic_term: o.academic_term,
      section_code: o.section_code,
      valid_from: o.valid_from,
      valid_to: o.valid_to,
    }))
  }
  if (entity === 'Combined' || entity === 'StudentEnrollments') {
    sheets.StudentEnrollments = state.enrollments.slice(0, 6).map((e) => ({
      student_roll: e.student_roll,
      offering_code: e.offering_code,
      course_code: e.course_code,
      faculty_id: e.faculty_id,
    }))
  }
  if (entity === 'Combined' || entity === 'CYF') {
    sheets.CYF = state.slots.slice(0, 12).map((s) => ({
      id: s.id,
      roll: s.roll,
      faculty_id: s.faculty_id,
      faculty_name: s.faculty_name,
      course: s.course,
      course_code: s.course_code ?? '',
      weekday: s.weekday,
      period: s.period,
      start_time: s.start_time,
      end_time: s.end_time,
      room: s.room ?? 'R-201',
      valid_from: s.valid_from,
      valid_to: s.valid_to,
    }))
  }
  if (entity === 'Combined' || entity === 'Holidays') {
    sheets.Holidays = [
      { date: '2026-12-25', title: 'Christmas Holiday', department: 'ALL' },
      { date: '2027-01-26', title: 'Republic Day', department: 'ALL' },
    ]
  }

  exportWorkbook(sheets, `AttendSync-${entity}-Template.xlsx`)
}

export async function parseAndValidateWorkbook(
  file: File,
  currentState: AppState
): Promise<ParsedWorkbookResult> {
  return parseAndValidateWorkbookBuffer(await file.arrayBuffer(), currentState)
}

export function parseAndValidateWorkbookBuffer(
  buffer: ArrayBuffer,
  currentState: AppState
): ParsedWorkbookResult {
  const wb = XLSX.read(buffer, { type: 'array' })
  const readSheet = (name: string) =>
    wb.Sheets[name] ? XLSX.utils.sheet_to_json<Record<string, unknown>>(wb.Sheets[name], { defval: '' }) : []

  const errors: ImportValidationError[] = []
  const warnings: string[] = []
  let totalRowsScanned = 0
  let duplicateCount = 0

  // 1. Departments
  const departments: Department[] = []
  const deptSeen = new Set<string>()
  readSheet('Departments').forEach((r, i) => {
    totalRowsScanned++
    const rowNum = i + 2
    const code = String(r.code ?? '').trim().toUpperCase()
    const name = String(r.name ?? '').trim()
    const hod_name = String(r.hod_name ?? 'Department HOD').trim()
    if (!code) errors.push({ sheet: 'Departments', row: rowNum, field: 'code', value: code, message: 'Department code is required.' })
    if (!name) errors.push({ sheet: 'Departments', row: rowNum, field: 'name', value: name, message: 'Department name is required.' })
    if (code && deptSeen.has(code)) {
      duplicateCount++
      warnings.push(`Departments row ${rowNum}: duplicate department code ${code}.`)
    }
    if (code && name) {
      deptSeen.add(code)
      departments.push({ id: `dept-${code.toLowerCase()}`, code, name, hod_name, hod_profile_id: null })
    }
  })

  // 2. Faculty
  const faculty: FacultyMember[] = []
  const facSeen = new Set<string>()
  readSheet('Faculty').forEach((r, i) => {
    totalRowsScanned++
    const rowNum = i + 2
    const faculty_id = String(r.faculty_id ?? '').trim().toUpperCase()
    const name = String(r.name ?? '').trim()
    const department = String(r.department ?? '').trim().toUpperCase()
    const designation = String(r.designation ?? 'Assistant Professor').trim()
    const email = String(r.email ?? `${faculty_id.toLowerCase()}@adityauniversity.edu.in`).trim()
    if (!faculty_id) errors.push({ sheet: 'Faculty', row: rowNum, field: 'faculty_id', value: faculty_id, message: 'Faculty ID is required.' })
    if (!name) errors.push({ sheet: 'Faculty', row: rowNum, field: 'name', value: name, message: 'Faculty name is required.' })
    if (!department) errors.push({ sheet: 'Faculty', row: rowNum, field: 'department', value: department, message: 'Department is required.' })
    if (faculty_id && facSeen.has(faculty_id)) {
      duplicateCount++
      warnings.push(`Faculty row ${rowNum}: duplicate faculty_id ${faculty_id}.`)
    }
    if (faculty_id && name && department) {
      facSeen.add(faculty_id)
      faculty.push({ id: `fac-${faculty_id.toLowerCase()}`, faculty_id, name, department, designation, email, is_active: true })
    }
  })

  // 3. Students
  const students: Student[] = []
  const stuSeen = new Set<string>()
  readSheet('Students').forEach((r, i) => {
    totalRowsScanned++
    const rowNum = i + 2
    const roll = String(r.roll ?? '').trim().toUpperCase()
    const name = String(r.name ?? '').trim()
    const department = String(r.department ?? '').trim().toUpperCase()
    const semester = Number(r.semester || 5)
    const section = String(r.section || 'A').trim().toUpperCase()
    if (!roll) errors.push({ sheet: 'Students', row: rowNum, field: 'roll', value: roll, message: 'Roll number is required.' })
    if (!name) errors.push({ sheet: 'Students', row: rowNum, field: 'name', value: name, message: 'Student name is required.' })
    if (!department) errors.push({ sheet: 'Students', row: rowNum, field: 'department', value: department, message: 'Department is required.' })
    if (roll && stuSeen.has(roll)) {
      duplicateCount++
      warnings.push(`Students row ${rowNum}: duplicate roll ${roll}.`)
    }
    if (roll && name && department) {
      stuSeen.add(roll)
      students.push({ roll, name, department, semester: Number.isFinite(semester) ? semester : 5, section, status: 'active' })
    }
  })

  // 4. Courses
  const courses: Course[] = []
  readSheet('Courses').forEach((r, i) => {
    totalRowsScanned++
    const rowNum = i + 2
    const code = String(r.code ?? '').trim().toUpperCase()
    const title = String(r.title ?? '').trim()
    const department = String(r.department ?? '').trim().toUpperCase()
    const credits = Number(r.credits || 3)
    const semester = Number(r.semester || 5)
    if (!code || !title || !department) {
      errors.push({ sheet: 'Courses', row: rowNum, field: 'code/title/department', value: code, message: 'Code, title, and department are required.' })
      return
    }
    courses.push({ id: `course-${code.toLowerCase()}`, code, title, department, credits, semester })
  })

  // 5. CourseOfferings
  const courseOfferings: CourseOffering[] = []
  readSheet('CourseOfferings').forEach((r, i) => {
    totalRowsScanned++
    const rowNum = i + 2
    const offering_code = String(r.offering_code ?? '').trim().toUpperCase()
    const course_code = String(r.course_code ?? '').trim().toUpperCase()
    const faculty_id = String(r.faculty_id ?? '').trim().toUpperCase()
    const valid_from = String(r.valid_from || '2020-01-01').trim()
    const valid_to = String(r.valid_to || '2099-12-31').trim()
    if (!offering_code || !course_code || !faculty_id) {
      errors.push({ sheet: 'CourseOfferings', row: rowNum, field: 'offering_code', value: offering_code, message: 'offering_code, course_code and faculty_id are required.' })
      return
    }
    if (!validDate(valid_from) || !validDate(valid_to) || valid_from > valid_to) {
      errors.push({ sheet: 'CourseOfferings', row: rowNum, field: 'valid_from/valid_to', value: `${valid_from}..${valid_to}`, message: 'Invalid validity date range.' })
      return
    }
    const courseTitle = [...currentState.courses, ...courses].find((c) => c.code === course_code)?.title || course_code
    const facName = [...currentState.faculty, ...faculty].find((f) => f.faculty_id === faculty_id)?.name || faculty_id
    courseOfferings.push({
      id: `off-${offering_code.toLowerCase()}`,
      offering_code,
      course_code,
      course_title: courseTitle,
      faculty_id,
      faculty_name: facName,
      academic_term: String(r.academic_term || '2026-27 ODD'),
      section_code: String(r.section_code || 'CYF-1'),
      valid_from,
      valid_to,
    })
  })

  // 6. StudentEnrollments
  const enrollments: StudentEnrollment[] = []
  readSheet('StudentEnrollments').forEach((r, i) => {
    totalRowsScanned++
    const rowNum = i + 2
    const student_roll = String(r.student_roll ?? '').trim().toUpperCase()
    const offering_code = String(r.offering_code ?? '').trim().toUpperCase()
    const course_code = String(r.course_code ?? '').trim().toUpperCase()
    const faculty_id = String(r.faculty_id ?? '').trim().toUpperCase()
    if (!student_roll || !offering_code) {
      errors.push({ sheet: 'StudentEnrollments', row: rowNum, field: 'student_roll/offering_code', value: student_roll, message: 'student_roll and offering_code are required.' })
      return
    }
    enrollments.push({
      id: `enr-${student_roll}-${offering_code}`,
      student_roll,
      offering_code,
      course_code,
      faculty_id,
      status: 'enrolled',
    })
  })

  // 7. Individual CYF Timetable Slots
  const knownRolls = new Set([...currentState.students, ...students].map((s) => s.roll))
  const slots: Slot[] = []
  const slotSeen = new Set<string>()
  readSheet('CYF').forEach((r, i) => {
    totalRowsScanned++
    const rowNum = i + 2
    const id = String(r.id || `slot-${rowNum}-${crypto.randomUUID().slice(0, 8)}`).trim()
    const roll = String(r.roll ?? '').trim().toUpperCase()
    const faculty_id = String(r.faculty_id ?? '').trim().toUpperCase()
    const faculty_name = String(r.faculty_name ?? '').trim()
    const course = String(r.course ?? '').trim()
    const course_code = String(r.course_code ?? '').trim().toUpperCase()
    const weekday = Number(r.weekday)
    const period = String(r.period ?? '').trim()
    const start_time = String(r.start_time ?? '').trim().slice(0, 5)
    const end_time = String(r.end_time ?? '').trim().slice(0, 5)
    const room = String(r.room ?? 'Academic Block').trim()
    const valid_from = String(r.valid_from ?? '').trim()
    const valid_to = String(r.valid_to ?? '').trim()

    let rowHasError = false
    if (!roll || !knownRolls.has(roll)) {
      errors.push({ sheet: 'CYF', row: rowNum, field: 'roll', value: roll, message: 'Unknown student roll number (must exist in Students sheet or database).' })
      rowHasError = true
    }
    if (!faculty_id || !faculty_name || !course || !period) {
      errors.push({ sheet: 'CYF', row: rowNum, field: 'faculty/course/period', value: `${faculty_id}/${course}`, message: 'faculty_id, faculty_name, course, and period are required.' })
      rowHasError = true
    }
    if (!Number.isInteger(weekday) || weekday < 0 || weekday > 6) {
      errors.push({ sheet: 'CYF', row: rowNum, field: 'weekday', value: String(r.weekday), message: 'Weekday must be an integer 0 (Sun) through 6 (Sat).' })
      rowHasError = true
    }
    if (!validTime(start_time) || !validTime(end_time) || start_time >= end_time) {
      errors.push({ sheet: 'CYF', row: rowNum, field: 'start_time/end_time', value: `${start_time}-${end_time}`, message: 'Times must be HH:MM (24h text) and end_time > start_time.' })
      rowHasError = true
    }
    if (!validDate(valid_from) || !validDate(valid_to) || valid_from > valid_to) {
      errors.push({ sheet: 'CYF', row: rowNum, field: 'valid_from/valid_to', value: `${valid_from}..${valid_to}`, message: 'Dates must be YYYY-MM-DD text and valid_from <= valid_to.' })
      rowHasError = true
    }
    if (slotSeen.has(id)) {
      duplicateCount++
      warnings.push(`CYF row ${rowNum}: duplicate slot id ${id}.`)
    }
    if (!rowHasError) {
      slotSeen.add(id)
      slots.push({ id, roll, faculty_id, faculty_name, course, course_code, weekday, period, start_time, end_time, room, valid_from, valid_to })
    }
  })

  // 8. Holidays
  const holidays: CalendarEvent[] = []
  readSheet('Holidays').forEach((r, i) => {
    totalRowsScanned++
    const rowNum = i + 2
    const date = String(r.date ?? '').trim()
    const title = String(r.title || 'University Holiday').trim()
    const department = String(r.department || 'ALL').trim().toUpperCase()
    if (!validDate(date)) {
      errors.push({ sheet: 'Holidays', row: rowNum, field: 'date', value: date, message: 'Holiday date must be YYYY-MM-DD text.' })
      return
    }
    holidays.push({ id: `hol-${date}`, date, title, event_type: 'holiday', department, is_holiday: true })
  })

  if (totalRowsScanned === 0) {
    errors.push({
      sheet: 'Workbook',
      row: 0,
      field: 'sheets',
      value: wb.SheetNames.join(', '),
      message: 'No recognized sheets found. Use the official AttendSync Excel template.',
    })
  }

  return {
    departments,
    faculty,
    students,
    courses,
    courseOfferings,
    enrollments,
    slots,
    holidays,
    errors,
    warnings,
    totalRowsScanned,
    duplicateCount,
  }
}

export function exportValidationErrors(errors: ImportValidationError[]): void {
  exportWorkbook(
    {
      ValidationErrors: errors.map((e) => ({
        Sheet: e.sheet,
        Row: e.row,
        Field: e.field,
        Value: e.value,
        Message: e.message,
      })),
    },
    'AttendSync-Import-Validation-Errors.xlsx'
  )
}
