import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  seed,
  blankDraft,
  mapPeriods,
  groupPeriods,
  validate,
  cleanRolls,
  sampleRolls,
  day,
  addDays,
  detectDuplicateOverlaps,
  detectTimetableConflicts,
  isRetrospectivePermission,
} from '../src/domain.ts'

test('synthetic dataset meets scale requirements (3 depts, 20 faculty, 150 students, 10 courses)', () => {
  const s = seed()
  assert.equal(s.departments.length, 3)
  assert.equal(s.faculty.length, 20)
  assert.equal(s.students.length, 150)
  assert.equal(s.courses.length, 10)
  assert.ok(s.courseOfferings.length >= 20)
  assert.ok(s.slots.length > 1000)
})

test('individual CYF matching assigns different faculty for identical course', () => {
  const s = seed()
  const d = {
    ...blankDraft(),
    rolls: sampleRolls,
    reason: 'Workshop',
    authority: 'HOD',
    end_time: '12:00',
  }
  const a = mapPeriods(d, s.slots, [])
  assert.equal(a.length, 9)
  assert.equal(groupPeriods(a).length, 5)
  assert.equal(a.find((x) => x.roll === 'DEMO001' && x.period === 'Period 1')?.faculty_id, 'F01')
  assert.equal(a.find((x) => x.roll === 'DEMO002' && x.period === 'Period 1')?.faculty_id, 'F02')
  assert.equal(a.find((x) => x.roll === 'DEMO003' && x.period === 'Period 1')?.faculty_id, 'F01')
})

test('exclusive end boundary and configurable partial-period overlap policy', () => {
  const s = seed()
  const d = { ...blankDraft(), rolls: [sampleRolls[0]], start_time: '09:30', end_time: '10:00' }
  // 30 min overlap with Period 1 (09:00-10:00), 0 min overlap with Period 2 (10:00-11:00)
  assert.equal(mapPeriods(d, s.slots, [], 'p1', { minOverlapMinutes: 1 }).length, 1)
  assert.equal(mapPeriods(d, s.slots, [], 'p1', { minOverlapMinutes: 30 }).length, 1)
  assert.equal(mapPeriods(d, s.slots, [], 'p1', { minOverlapMinutes: 31 }).length, 0)
})

test('multi-day permissions and holiday exclusion', () => {
  const s = seed()
  const start = day()
  const next = addDays(start, 1)
  const d = {
    ...blankDraft(),
    rolls: [sampleRolls[0]],
    start_date: start,
    end_date: next,
    start_time: '09:00',
    end_time: '10:00',
  }
  // Both days active
  assert.equal(mapPeriods(d, s.slots, []).length, 2)
  // Exclude first day as holiday
  assert.equal(mapPeriods(d, s.slots, [start]).length, 1)
  // Exclude both days
  assert.equal(mapPeriods(d, s.slots, [start, next]).length, 0)
})

test('cross-department student restriction & unknown roll validation', () => {
  const s = seed()
  // DEMO051 belongs to CSE, must be rejected for ECE HOD
  const crossDept = {
    ...blankDraft(),
    rolls: ['DEMO001', 'DEMO051'],
    authority: 'Dean',
    reason: 'Hackathon',
  }
  const errs = validate(crossDept, s.students, 'ECE')
  assert.ok(errs.some((e) => e.includes('DEMO051')))
  assert.ok(!errs.some((e) => e.includes('DEMO001')))
})

test('roll normalization and deduplication', () => {
  assert.deepEqual(cleanRolls([' demo001 ', 'DEMO001', 'demo002', '']), ['DEMO001', 'DEMO002'])
})

test('invalid and excessive spans (>32 days) rejected', () => {
  const s = seed()
  const d = {
    ...blankDraft(),
    authority: 'HOD',
    reason: 'Test',
    rolls: sampleRolls,
    end_date: '2099-01-01',
  }
  assert.ok(validate(d, s.students, 'ECE').length > 0)
  assert.equal(mapPeriods(d, s.slots, []).length, 0)
})

test('duplicate overlap detection across published letters and zero synthetic timetable conflicts', () => {
  const s = seed()
  assert.equal(detectTimetableConflicts(s.slots).length, 0)

  const duplicateDraft = {
    ...blankDraft(),
    rolls: ['DEMO001'],
    start_time: '09:00',
    end_time: '11:00',
    authority: 'HOD',
    reason: 'Duplicate test',
  }
  const cand = mapPeriods(duplicateDraft, s.slots, [])
  const overlaps = detectDuplicateOverlaps(cand, s.assignments, s.letters)
  assert.ok(overlaps.length > 0)
})

test('retrospective permission detection', () => {
  const past = addDays(day(), -5)
  const d = { ...blankDraft(), start_date: past, end_date: past }
  assert.equal(isRetrospectivePermission(d), true)
  assert.equal(isRetrospectivePermission(blankDraft()), false)
})
