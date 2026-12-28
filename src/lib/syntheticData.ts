import type {
  AppState,
  CalendarEvent,
  Course,
  CourseOffering,
  Department,
  FacultyMember,
  Letter,
  NotificationItem,
  Profile,
  Slot,
  Student,
  StudentEnrollment,
} from '../types/index.ts'
import { addDays, blankDraft, day, mapPeriods } from './cyfEngine.ts'

export const sampleRolls = ['DEMO001', 'DEMO002', 'DEMO003']

export const demoProfiles: Profile[] = [
  {
    id: 'admin',
    name: 'Dr. Ramesh Naidu',
    role: 'admin',
    department: 'ALL',
    faculty_id: null,
    email: 'admin@demo.adityauniversity.edu.in',
    designation: 'Dean of Academic Operations',
    is_active: true,
  },
  {
    id: 'hod',
    name: 'Dr. Kavitha Rao',
    role: 'hod',
    department: 'ECE',
    faculty_id: null,
    email: 'hod.ece@demo.adityauniversity.edu.in',
    designation: 'Head of Department – ECE',
    is_active: true,
  },
  {
    id: 'faculty',
    name: 'Prof. Meera Shah',
    role: 'faculty',
    department: 'ECE',
    faculty_id: 'F01',
    email: 'meera.shah@demo.adityauniversity.edu.in',
    designation: 'Associate Professor',
    is_active: true,
  },
]

const FIRST_NAMES = [
  'Aarav', 'Isha', 'Rohan', 'Ananya', 'Karthik', 'Divya', 'Pranav', 'Sneha', 'Vikram', 'Meghna',
  'Siddharth', 'Keerthi', 'Aditya', 'Niharika', 'Varun', 'Pooja', 'Harsha', 'Lakshmi', 'Teja', 'Bhavana',
  'Nikhil', 'Swathi', 'Sai', 'Kavya', 'Arjun', 'Manasa', 'Charan', 'Shravani', 'Deepak', 'Pavani',
]

const LAST_NAMES = [
  'Kumar', 'Rao', 'Patel', 'Reddy', 'Sharma', 'Naidu', 'Verma', 'Iyer', 'Chowdary', 'Prasad',
  'Menon', 'Das', 'Kulkarni', 'Joshi', 'Murthy',
]

export function generateSyntheticState(): AppState {
  const today = day()
  const yesterday = addDays(today, -1)
  const twoDaysAgo = addDays(today, -2)
  const tomorrow = addDays(today, 1)
  const inThreeDays = addDays(today, 3)

  // 1. 3 Departments
  const departments: Department[] = [
    { id: 'dept-ece', code: 'ECE', name: 'Electronics & Communication Engineering', hod_name: 'Dr. Kavitha Rao', hod_profile_id: 'hod' },
    { id: 'dept-cse', code: 'CSE', name: 'Computer Science & Engineering', hod_name: 'Dr. Suresh Babu', hod_profile_id: 'hod-cse' },
    { id: 'dept-eee', code: 'EEE', name: 'Electrical & Electronics Engineering', hod_name: 'Dr. Padma Latha', hod_profile_id: 'hod-eee' },
  ]

  // 2. 20 Faculty Members across 3 departments
  const facultySpecs: Array<[string, string, string, string]> = [
    ['F01', 'Prof. Meera Shah', 'ECE', 'Associate Professor'],
    ['F02', 'Prof. Nikhil Verma', 'ECE', 'Assistant Professor'],
    ['F03', 'Prof. Asha Das', 'CSE', 'Associate Professor'], // Cross-dept teaching Data Structures to ECE!
    ['F04', 'Prof. Dev Menon', 'ECE', 'Assistant Professor'],
    ['F05', 'Dr. Srinivas Rao', 'ECE', 'Professor'],
    ['F06', 'Prof. Sunitha Devi', 'ECE', 'Assistant Professor'],
    ['F07', 'Dr. Rajeshwari K.', 'ECE', 'Associate Professor'],
    ['F08', 'Prof. Kiran Kumar', 'CSE', 'Associate Professor'],
    ['F09', 'Dr. Venkat Ramana', 'CSE', 'Professor'],
    ['F10', 'Prof. Anjali Nair', 'CSE', 'Assistant Professor'],
    ['F11', 'Prof. Harish Chandra', 'CSE', 'Assistant Professor'],
    ['F12', 'Dr. Madhavi Latha', 'CSE', 'Associate Professor'],
    ['F13', 'Prof. Pradeep Varma', 'CSE', 'Assistant Professor'],
    ['F14', 'Prof. Shalini Gupta', 'CSE', 'Assistant Professor'],
    ['F15', 'Dr. Narasimha Murthy', 'EEE', 'Professor'],
    ['F16', 'Prof. Jyothi Prakash', 'EEE', 'Associate Professor'],
    ['F17', 'Prof. Ravi Teja', 'EEE', 'Assistant Professor'],
    ['F18', 'Prof. Gayathri S.', 'EEE', 'Assistant Professor'],
    ['F19', 'Dr. Mohan Krishna', 'EEE', 'Associate Professor'],
    ['F20', 'Prof. Deepika Reddy', 'EEE', 'Assistant Professor'],
  ]

  const faculty: FacultyMember[] = facultySpecs.map(([code, name, dept, designation]) => ({
    id: `fac-${code.toLowerCase()}`,
    faculty_id: code,
    name,
    department: dept,
    designation,
    email: `${code.toLowerCase()}.${name.split(' ').slice(-1)[0].toLowerCase().replace(/[^a-z]/g, '')}@demo.adityauniversity.edu.in`,
    is_active: true,
  }))

  // 3. Staff profiles (for Admin Staff Management view)
  const staffProfiles: Profile[] = [
    ...demoProfiles,
    {
      id: 'hod-cse',
      name: 'Dr. Suresh Babu',
      role: 'hod',
      department: 'CSE',
      faculty_id: null,
      email: 'hod.cse@demo.adityauniversity.edu.in',
      designation: 'Head of Department – CSE',
      is_active: true,
    },
    {
      id: 'hod-eee',
      name: 'Dr. Padma Latha',
      role: 'hod',
      department: 'EEE',
      faculty_id: null,
      email: 'hod.eee@demo.adityauniversity.edu.in',
      designation: 'Head of Department – EEE',
      is_active: true,
    },
    ...faculty.slice(1, 8).map((f) => ({
      id: `prof-${f.faculty_id.toLowerCase()}`,
      name: f.name,
      role: 'faculty' as const,
      department: f.department,
      faculty_id: f.faculty_id,
      email: f.email,
      designation: f.designation,
      is_active: f.is_active,
    })),
  ]

  // 4. 10 Courses
  const courses: Course[] = [
    { id: 'c1', code: 'EC301', title: 'Digital Electronics', department: 'ECE', credits: 4, semester: 5 },
    { id: 'c2', code: 'CS204', title: 'Data Structures', department: 'CSE', credits: 4, semester: 5 },
    { id: 'c3', code: 'EC302', title: 'Signals & Systems', department: 'ECE', credits: 3, semester: 5 },
    { id: 'c4', code: 'EC305', title: 'VLSI Design', department: 'ECE', credits: 3, semester: 5 },
    { id: 'c5', code: 'CS301', title: 'Operating Systems', department: 'CSE', credits: 4, semester: 5 },
    { id: 'c6', code: 'CS302', title: 'Database Systems', department: 'CSE', credits: 4, semester: 5 },
    { id: 'c7', code: 'CS305', title: 'Machine Learning', department: 'CSE', credits: 3, semester: 5 },
    { id: 'c8', code: 'EE301', title: 'Power Systems', department: 'EEE', credits: 4, semester: 5 },
    { id: 'c9', code: 'EE302', title: 'Control Systems', department: 'EEE', credits: 3, semester: 5 },
    { id: 'c10', code: 'EE304', title: 'Power Electronics', department: 'EEE', credits: 3, semester: 5 },
  ]

  const facultyByCode = new Map(faculty.map((f) => [f.faculty_id, f]))

  // 5. Course Offerings (Multiple faculty per course to model CYF!)
  const offeringPairs: Array<[string, string, string, string]> = [
    ['EC301-A', 'EC301', 'F01', 'CYF-1'],
    ['EC301-B', 'EC301', 'F02', 'CYF-2'],
    ['CS204-A', 'CS204', 'F03', 'CYF-1'],
    ['CS204-B', 'CS204', 'F08', 'CYF-2'],
    ['EC302-A', 'EC302', 'F01', 'CYF-1'],
    ['EC302-B', 'EC302', 'F04', 'CYF-2'],
    ['EC305-A', 'EC305', 'F05', 'CYF-1'],
    ['EC305-B', 'EC305', 'F06', 'CYF-2'],
    ['CS301-A', 'CS301', 'F09', 'CYF-1'],
    ['CS301-B', 'CS301', 'F10', 'CYF-2'],
    ['CS302-A', 'CS302', 'F11', 'CYF-1'],
    ['CS302-B', 'CS302', 'F12', 'CYF-2'],
    ['CS305-A', 'CS305', 'F13', 'CYF-1'],
    ['CS305-B', 'CS305', 'F14', 'CYF-2'],
    ['EE301-A', 'EE301', 'F15', 'CYF-1'],
    ['EE301-B', 'EE301', 'F16', 'CYF-2'],
    ['EE302-A', 'EE302', 'F17', 'CYF-1'],
    ['EE302-B', 'EE302', 'F18', 'CYF-2'],
    ['EE304-A', 'EE304', 'F19', 'CYF-1'],
    ['EE304-B', 'EE304', 'F20', 'CYF-2'],
  ]

  const courseOfferings: CourseOffering[] = offeringPairs.map(([offCode, cCode, fCode, sec]) => {
    const c = courses.find((x) => x.code === cCode)!
    const f = facultyByCode.get(fCode)!
    return {
      id: `off-${offCode.toLowerCase()}`,
      offering_code: offCode,
      course_code: c.code,
      course_title: c.title,
      faculty_id: f.faculty_id,
      faculty_name: f.name,
      academic_term: '2026-27 ODD',
      section_code: sec,
      valid_from: '2020-01-01',
      valid_to: '2099-12-31',
    }
  })

  // 6. 150 Students (50 ECE, 50 CSE, 50 EEE)
  // First 3 ECE students keep exact DEMO001, DEMO002, DEMO003 names & CYF mapping for deterministic tests.
  const students: Student[] = []
  for (let i = 0; i < 150; i++) {
    const roll = `DEMO${String(i + 1).padStart(3, '0')}`
    const dept = i < 50 ? 'ECE' : i < 100 ? 'CSE' : 'EEE'
    const name =
      i === 0
        ? 'Aarav Kumar'
        : i === 1
          ? 'Isha Rao'
          : i === 2
            ? 'Rohan Patel'
            : `${FIRST_NAMES[i % FIRST_NAMES.length]} ${LAST_NAMES[Math.floor(i / 2) % LAST_NAMES.length]}`
    students.push({
      roll,
      name,
      department: dept,
      semester: 5,
      section: i % 2 === 0 ? 'A' : 'B',
      email: `${roll.toLowerCase()}@demo.adityauniversity.edu.in`,
      status: 'active',
    })
  }

  // 7. Individual CYF Enrollments & Timetable Slots
  const enrollments: StudentEnrollment[] = []
  const slots: Slot[] = []
  const periods = [
    { label: 'Period 1', start: '09:00', end: '10:00', room: 'R-201' },
    { label: 'Period 2', start: '10:00', end: '11:00', room: 'R-204' },
    { label: 'Period 3', start: '11:00', end: '12:00', room: 'R-302' },
  ]

  students.forEach((student, idx) => {
    let chosenOfferings: CourseOffering[]
    if (student.department === 'ECE') {
      // Exact CYF split: DEMO001 & DEMO003 -> F01 for Digital Electronics; DEMO002 -> F02
      const p1 = idx % 3 === 1 ? 'EC301-B' : 'EC301-A'
      const p2 = idx < 3 ? 'CS204-A' : idx % 2 === 0 ? 'CS204-A' : 'CS204-B'
      const p3 = idx === 2 ? 'EC302-B' : idx % 3 === 2 ? 'EC302-B' : 'EC302-A'
      chosenOfferings = [p1, p2, p3].map((code) => courseOfferings.find((o) => o.offering_code === code)!)
    } else if (student.department === 'CSE') {
      const p1 = idx % 2 === 0 ? 'CS301-A' : 'CS301-B'
      const p2 = idx % 3 === 0 ? 'CS302-B' : 'CS302-A'
      const p3 = idx % 2 === 0 ? 'CS305-A' : 'CS305-B'
      chosenOfferings = [p1, p2, p3].map((code) => courseOfferings.find((o) => o.offering_code === code)!)
    } else {
      const p1 = idx % 2 === 0 ? 'EE301-A' : 'EE301-B'
      const p2 = idx % 3 === 0 ? 'EE302-B' : 'EE302-A'
      const p3 = idx % 2 === 0 ? 'EE304-A' : 'EE304-B'
      chosenOfferings = [p1, p2, p3].map((code) => courseOfferings.find((o) => o.offering_code === code)!)
    }

    chosenOfferings.forEach((off, pIdx) => {
      enrollments.push({
        id: `enr-${student.roll}-${off.offering_code}`,
        student_roll: student.roll,
        offering_code: off.offering_code,
        course_code: off.course_code,
        faculty_id: off.faculty_id,
        status: 'enrolled',
      })
      // Generate slots for all 7 days for first 25 students per dept (plus Mon-Sat for all) so demos work on any day of the week
      const weekdays = idx % 50 < 15 ? [0, 1, 2, 3, 4, 5, 6] : [1, 2, 3, 4, 5, 6]
      for (const weekday of weekdays) {
        const pr = periods[pIdx]
        slots.push({
          id: `${student.roll}-${weekday}-${pIdx}`,
          roll: student.roll,
          faculty_id: off.faculty_id,
          faculty_name: off.faculty_name,
          course: off.course_title,
          course_code: off.course_code,
          weekday,
          period: pr.label,
          start_time: pr.start,
          end_time: pr.end,
          room: pr.room,
          valid_from: off.valid_from,
          valid_to: off.valid_to,
        })
      }
    })
  })

  // 8. Academic Calendar
  const calendar: CalendarEvent[] = [
    { id: 'cal-1', date: '2026-01-26', title: 'Republic Day', event_type: 'holiday', department: 'ALL', is_holiday: true },
    { id: 'cal-2', date: '2026-08-15', title: 'Independence Day', event_type: 'holiday', department: 'ALL', is_holiday: true },
    { id: 'cal-3', date: '2026-10-02', title: 'Gandhi Jayanti', event_type: 'holiday', department: 'ALL', is_holiday: true },
    { id: 'cal-4', date: '2026-12-25', title: 'Christmas Holiday', event_type: 'holiday', department: 'ALL', is_holiday: true },
    { id: 'cal-5', date: addDays(today, 10), title: 'Mid-Semester Examinations', event_type: 'exam', department: 'ALL', is_holiday: false },
  ]
  const holidays = calendar.filter((c) => c.is_holiday).map((c) => c.date)

  // 9. Sample Permission Letters (Published today, upcoming, historical, and revoked across departments)
  const letters: Letter[] = [
    {
      ...blankDraft(),
      id: 'demo-letter',
      reference_no: 'AU/ECE/2026/PERM-041',
      department: 'ECE',
      authority: 'HOD – ECE',
      approval_date: today,
      start_date: today,
      end_date: today,
      start_time: '09:00',
      end_time: '11:00',
      reason: 'Innovation & Embedded Systems Workshop',
      rolls: ['DEMO001', 'DEMO002'],
      status: 'published',
      extraction_mode: 'synthetic',
      created_at: new Date().toISOString(),
      verified_by: 'Dr. Kavitha Rao',
      verified_at: new Date().toISOString(),
      path: null,
      created_by: 'hod',
    },
    {
      ...blankDraft(),
      id: 'demo-letter-upcoming',
      reference_no: 'AU/ECE/2026/PERM-042',
      department: 'ECE',
      authority: 'Dean – Student Affairs',
      approval_date: today,
      start_date: tomorrow,
      end_date: inThreeDays,
      start_time: '09:00',
      end_time: '12:00',
      reason: 'National VLSI Hackathon Representation',
      rolls: ['DEMO001', 'DEMO003', 'DEMO004', 'DEMO005'],
      status: 'published',
      extraction_mode: 'paddle_ocr',
      created_at: new Date(Date.now() - 3600_000).toISOString(),
      verified_by: 'Dr. Kavitha Rao',
      verified_at: new Date(Date.now() - 3500_000).toISOString(),
      path: null,
      created_by: 'hod',
    },
    {
      ...blankDraft(),
      id: 'demo-letter-cse',
      reference_no: 'AU/CSE/2026/PERM-118',
      department: 'CSE',
      authority: 'Principal – Aditya University',
      approval_date: yesterday,
      start_date: yesterday,
      end_date: today,
      start_time: '09:00',
      end_time: '12:00',
      reason: 'Smart India Hackathon Regional Qualifier',
      rolls: ['DEMO051', 'DEMO052', 'DEMO053', 'DEMO054', 'DEMO055'],
      status: 'published',
      extraction_mode: 'pdf_text',
      created_at: new Date(Date.now() - 86400_000).toISOString(),
      verified_by: 'Dr. Suresh Babu',
      verified_at: new Date(Date.now() - 85000_000).toISOString(),
      path: null,
      created_by: 'hod-cse',
    },
    {
      ...blankDraft(),
      id: 'demo-letter-revoked',
      reference_no: 'AU/ECE/2026/PERM-039',
      department: 'ECE',
      authority: 'Sports Coordinator',
      approval_date: twoDaysAgo,
      start_date: twoDaysAgo,
      end_date: twoDaysAgo,
      start_time: '10:00',
      end_time: '12:00',
      reason: 'Inter-University Athletics Trials (Rescheduled)',
      rolls: ['DEMO002', 'DEMO003'],
      status: 'revoked',
      extraction_mode: 'manual',
      created_at: new Date(Date.now() - 172800_000).toISOString(),
      verified_by: 'Dr. Kavitha Rao',
      verified_at: new Date(Date.now() - 172000_000).toISOString(),
      revoked_at: new Date(Date.now() - 160000_000).toISOString(),
      revocation_reason: 'Event postponed due to weather; updated letter awaited.',
      path: null,
      created_by: 'hod',
    },
  ]

  // 10. Compute mapped permission periods for all seeded letters
  const assignments = letters.flatMap((l) => {
    const mapped = mapPeriods(l, slots, holidays, l.id, { department: l.department }, calendar)
    return l.status === 'revoked' ? mapped.map((m) => ({ ...m, status: 'revoked' as const })) : mapped
  })

  // 11. Notifications for Faculty
  const notifications: NotificationItem[] = [
    {
      id: 'notif-1',
      faculty_id: 'F01',
      letter_id: 'demo-letter',
      type: 'permission_published',
      title: 'New Approved Attendance Permission',
      message: `1 student(s) across 2 class period(s) have HOD-verified permission on ${today}.`,
      is_read: false,
      read_at: null,
      created_at: new Date(Date.now() - 1200_000).toISOString(),
    },
    {
      id: 'notif-2',
      faculty_id: 'F01',
      letter_id: 'demo-letter-upcoming',
      type: 'upcoming_period',
      title: 'Upcoming Multi-Day Permission',
      message: `3 student(s) in your Digital Electronics / Signals & Systems classes have permission from ${tomorrow} to ${inThreeDays}.`,
      is_read: false,
      read_at: null,
      created_at: new Date(Date.now() - 3400_000).toISOString(),
    },
    {
      id: 'notif-3',
      faculty_id: 'F02',
      letter_id: 'demo-letter',
      type: 'permission_published',
      title: 'New Approved Attendance Permission',
      message: `DEMO002 has HOD-verified permission for Digital Electronics (Period 1) on ${today}.`,
      is_read: false,
      read_at: null,
      created_at: new Date(Date.now() - 1100_000).toISOString(),
    },
  ]

  // 12. Audit Logs
  const audit = [
    {
      id: 'audit-1',
      actor: 'Dr. Kavitha Rao',
      actor_role: 'hod' as const,
      department: 'ECE',
      action: 'Published',
      entity_type: 'permission_letter',
      entity_id: 'demo-letter',
      detail: 'AU/ECE/2026/PERM-041 — Innovation & Embedded Systems Workshop (2 students)',
      created_at: new Date().toISOString(),
    },
    {
      id: 'audit-2',
      actor: 'Dr. Kavitha Rao',
      actor_role: 'hod' as const,
      department: 'ECE',
      action: 'Published',
      entity_type: 'permission_letter',
      entity_id: 'demo-letter-upcoming',
      detail: 'AU/ECE/2026/PERM-042 — National VLSI Hackathon Representation (4 students)',
      created_at: new Date(Date.now() - 3600_000).toISOString(),
    },
    {
      id: 'audit-3',
      actor: 'Dr. Suresh Babu',
      actor_role: 'hod' as const,
      department: 'CSE',
      action: 'Published',
      entity_type: 'permission_letter',
      entity_id: 'demo-letter-cse',
      detail: 'AU/CSE/2026/PERM-118 — Smart India Hackathon Regional Qualifier (5 students)',
      created_at: new Date(Date.now() - 86400_000).toISOString(),
    },
    {
      id: 'audit-4',
      actor: 'Dr. Kavitha Rao',
      actor_role: 'hod' as const,
      department: 'ECE',
      action: 'Revoked',
      entity_type: 'permission_letter',
      entity_id: 'demo-letter-revoked',
      detail: 'AU/ECE/2026/PERM-039 — Event postponed due to weather',
      created_at: new Date(Date.now() - 160000_000).toISOString(),
    },
    {
      id: 'audit-5',
      actor: 'Dr. Ramesh Naidu',
      actor_role: 'admin' as const,
      department: 'ALL',
      action: 'Imported',
      entity_type: 'academic_data',
      entity_id: 'seed-2026',
      detail: 'Provisioned 150 students, 20 faculty, 10 courses and individual CYF timetables.',
      created_at: new Date(Date.now() - 259200_000).toISOString(),
    },
  ]

  return {
    departments,
    faculty,
    staffProfiles,
    students,
    courses,
    courseOfferings,
    enrollments,
    slots,
    calendar,
    holidays,
    letters,
    assignments,
    notifications,
    audit,
    settings: {
      minOverlapMinutes: 1,
      maxPermissionDays: 32,
      localOcrUrl: 'http://127.0.0.1:8001',
      darkMode: false,
      notifyOnPublish: true,
      notifyOnRevoke: true,
    },
  }
}
