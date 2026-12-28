import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as XLSX from 'xlsx'
import { seed } from '../src/domain.ts'
import { parseAndValidateWorkbookBuffer } from '../src/lib/excelEngine.ts'

function buildBuffer(sheets: Record<string, object[]>): ArrayBuffer {
  const wb = XLSX.utils.book_new()
  for (const [name, rows] of Object.entries(sheets)) {
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows), name)
  }
  const arr = XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as number[]
  return new Uint8Array(arr).buffer
}

test('Excel import validates all 8 academic sheets cleanly when well-formed', () => {
  const state = seed()
  const buf = buildBuffer({
    Departments: [{ code: 'MECH', name: 'Mechanical Engineering', hod_name: 'Dr. Prasad' }],
    Faculty: [{ faculty_id: 'F21', name: 'Prof. Anand', department: 'MECH', designation: 'Professor', email: 'anand@demo.edu' }],
    Students: [{ roll: 'DEMO901', name: 'Test Student', department: 'MECH', semester: 5, section: 'A' }],
    Courses: [{ code: 'ME301', title: 'Thermodynamics', department: 'MECH', credits: 4, semester: 5 }],
    CourseOfferings: [{ offering_code: 'ME301-A', course_code: 'ME301', faculty_id: 'F21', academic_term: '2026-27 ODD', section_code: 'CYF-1', valid_from: '2026-01-01', valid_to: '2026-12-31' }],
    StudentEnrollments: [{ student_roll: 'DEMO901', offering_code: 'ME301-A', course_code: 'ME301', faculty_id: 'F21' }],
    CYF: [{
      id: 'DEMO901-1-0',
      roll: 'DEMO901',
      faculty_id: 'F21',
      faculty_name: 'Prof. Anand',
      course: 'Thermodynamics',
      course_code: 'ME301',
      weekday: 1,
      period: 'Period 1',
      start_time: '09:00',
      end_time: '10:00',
      room: 'M-101',
      valid_from: '2026-01-01',
      valid_to: '2026-12-31',
    }],
    Holidays: [{ date: '2026-11-01', title: 'State Formation Day', department: 'ALL' }],
  })

  const res = parseAndValidateWorkbookBuffer(buf, state)
  assert.equal(res.errors.length, 0)
  assert.equal(res.departments.length, 1)
  assert.equal(res.faculty.length, 1)
  assert.equal(res.students.length, 1)
  assert.equal(res.courses.length, 1)
  assert.equal(res.courseOfferings.length, 1)
  assert.equal(res.enrollments.length, 1)
  assert.equal(res.slots.length, 1)
  assert.equal(res.holidays.length, 1)
})

test('Excel import never silently discards invalid rows and reports detailed errors', () => {
  const state = seed()
  const buf = buildBuffer({
    Students: [
      { roll: '', name: 'Missing Roll', department: 'ECE' },
      { roll: 'DEMO001', name: 'Duplicate Roll', department: 'ECE' },
      { roll: 'DEMO001', name: 'Duplicate Roll 2', department: 'ECE' },
    ],
    CYF: [
      {
        id: 'bad-slot-1',
        roll: 'NONEXISTENT999',
        faculty_id: 'F01',
        faculty_name: 'Prof. Meera Shah',
        course: 'Digital Electronics',
        weekday: 9, // invalid weekday
        period: 'Period 1',
        start_time: '11:00',
        end_time: '10:00', // end before start
        valid_from: '2026-12-31',
        valid_to: '2026-01-01', // inverted validity
      },
    ],
    Holidays: [{ date: 'not-a-date', title: 'Bad Holiday' }],
  })

  const res = parseAndValidateWorkbookBuffer(buf, state)
  assert.ok(res.errors.length >= 5)
  assert.ok(res.duplicateCount >= 1)
  assert.ok(res.errors.some((e) => e.sheet === 'Students' && e.field === 'roll'))
  assert.ok(res.errors.some((e) => e.sheet === 'CYF' && e.field === 'roll'))
  assert.ok(res.errors.some((e) => e.sheet === 'CYF' && e.field === 'weekday'))
  assert.ok(res.errors.some((e) => e.sheet === 'CYF' && e.field === 'start_time/end_time'))
  assert.ok(res.errors.some((e) => e.sheet === 'Holidays' && e.field === 'date'))
})
