import type {
  Assignment,
  CalendarEvent,
  Draft,
  Letter,
  MappingPolicy,
  OverlapWarning,
  Slot,
  Student,
  TimetableConflict,
} from '../types/index.ts'

export const day = (d = new Date()): string =>
  new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(d)

export const addDays = (dateStr: string, offset: number): string => {
  const x = new Date(dateStr + 'T00:00:00Z')
  x.setUTCDate(x.getUTCDate() + offset)
  return x.toISOString().slice(0, 10)
}

export const nextDay = (d: string): string => addDays(d, 1)

export const cleanRolls = (r: string[]): string[] => [
  ...new Set(r.map((x) => x.trim().toUpperCase()).filter(Boolean)),
]

export const validDate = (s: string): boolean =>
  /^\d{4}-\d{2}-\d{2}$/.test(s) &&
  !isNaN(Date.parse(s)) &&
  new Date(s).toISOString().slice(0, 10) === s

export const validTime = (s: string): boolean => /^([01]\d|2[0-3]):[0-5]\d$/.test(s)

export const timeToMinutes = (t: string): number => {
  const [h, m] = t.slice(0, 5).split(':').map(Number)
  return h * 60 + m
}

export const computeOverlapMinutes = (
  permStart: string,
  permEnd: string,
  classStart: string,
  classEnd: string
): number => {
  const ps = timeToMinutes(permStart)
  const pe = timeToMinutes(permEnd)
  const cs = timeToMinutes(classStart)
  const ce = timeToMinutes(classEnd)
  return Math.max(0, Math.min(pe, ce) - Math.max(ps, cs))
}

export const blankDraft = (): Draft => ({
  reference_no: '',
  authority: '',
  approval_date: day(),
  start_date: day(),
  end_date: day(),
  start_time: '09:00',
  end_time: '18:00',
  reason: '',
  rolls: [],
  extraction_mode: 'manual',
  document_sha256: null,
})

export function validateDraft(
  d: Draft,
  students: Student[],
  department: string,
  maxDays = 32
): string[] {
  const errors: string[] = []
  if (!d.authority.trim() || !d.reason.trim()) {
    errors.push('Approving authority and reason are required.')
  }
  if (![d.approval_date, d.start_date, d.end_date].every(validDate) || d.start_date > d.end_date) {
    errors.push('Enter valid dates in chronological order.')
  }
  if (!validTime(d.start_time) || !validTime(d.end_time) || d.start_time >= d.end_time) {
    errors.push('Daily end time must be after start time.')
  }
  if (
    validDate(d.start_date) &&
    validDate(d.end_date) &&
    Date.parse(d.end_date) - Date.parse(d.start_date) > (maxDays - 1) * 86400000
  ) {
    errors.push(`Maximum permission span is ${maxDays} calendar days.`)
  }
  const normalized = cleanRolls(d.rolls)
  if (!normalized.length) {
    errors.push('At least one roll number is required.')
  }
  const invalid = normalized.filter(
    (r) => !students.some((s) => s.roll === r && (department === 'ALL' || s.department === department))
  )
  if (invalid.length) {
    errors.push('Unknown or out-of-department roll numbers: ' + invalid.join(', '))
  }
  return errors
}

export function isRetrospectivePermission(d: Draft): boolean {
  return validDate(d.end_date) && d.end_date < day()
}

export function isHolidayDate(
  date: string,
  holidays: string[],
  calendar: CalendarEvent[] = [],
  department = 'ALL'
): boolean {
  if (holidays.includes(date)) return true
  return calendar.some(
    (ev) =>
      ev.date === date &&
      ev.is_holiday &&
      (ev.department === 'ALL' || department === 'ALL' || ev.department === department)
  )
}

/**
 * Deterministic Individual CYF Mapping Engine
 * Maps each listed student individually to their enrolled CYF timetable slots.
 * Overlap rule: permissionStart < classEnd AND permissionEnd > classStart
 * Supports configurable partial-period eligibility threshold (minOverlapMinutes).
 */
export function mapPeriods(
  d: Draft,
  slots: Slot[],
  holidays: string[],
  letterId = 'preview',
  policy: MappingPolicy = {},
  calendar: CalendarEvent[] = []
): Assignment[] {
  const result: Assignment[] = []
  const rolls = new Set(cleanRolls(d.rolls))
  const seen = new Set<string>()
  const minOverlap = Math.max(1, policy.minOverlapMinutes ?? 1)
  const dept = policy.department ?? d.department ?? 'ALL'

  if (
    !validDate(d.start_date) ||
    !validDate(d.end_date) ||
    d.start_date > d.end_date ||
    !validTime(d.start_time) ||
    !validTime(d.end_time) ||
    d.start_time >= d.end_time ||
    Date.parse(d.end_date) - Date.parse(d.start_date) > 31 * 86400000
  ) {
    return result
  }

  for (let date = d.start_date; date <= d.end_date; date = nextDay(date)) {
    if (isHolidayDate(date, holidays, calendar, dept)) continue
    const weekday = new Date(date + 'T00:00:00Z').getUTCDay()

    for (const s of slots) {
      if (!rolls.has(s.roll)) continue
      if (s.weekday !== weekday) continue
      if (date < s.valid_from || date > s.valid_to) continue
      // Interval overlap: permissionStart < classEnd AND permissionEnd > classStart
      if (!(d.start_time < s.end_time && d.end_time > s.start_time)) continue

      const overlapMinutes = computeOverlapMinutes(d.start_time, d.end_time, s.start_time, s.end_time)
      if (overlapMinutes < minOverlap) continue

      const periodMinutes = Math.max(1, timeToMinutes(s.end_time) - timeToMinutes(s.start_time))
      const id = [letterId, s.roll, s.faculty_id, s.course, date, s.start_time, s.end_time].join('|')
      if (seen.has(id)) continue
      seen.add(id)

      result.push({
        id,
        letter_id: letterId,
        roll: s.roll,
        faculty_id: s.faculty_id,
        faculty_name: s.faculty_name,
        course: s.course,
        course_code: s.course_code,
        date,
        period: s.period,
        start_time: s.start_time,
        end_time: s.end_time,
        overlap_minutes: overlapMinutes,
        period_minutes: periodMinutes,
        reason: d.reason || 'Approved permission',
        status: 'published',
        acknowledged_at: null,
      })
    }
  }

  return result.sort(
    (a, b) =>
      a.date.localeCompare(b.date) ||
      a.start_time.localeCompare(b.start_time) ||
      a.roll.localeCompare(b.roll)
  )
}

export function groupPeriods(rows: Assignment[]): Assignment[][] {
  const groups = new Map<string, Assignment[]>()
  for (const a of rows) {
    const k = [a.faculty_id, a.course, a.date, a.start_time, a.end_time, a.period].join('|')
    const existing = groups.get(k)
    if (existing) existing.push(a)
    else groups.set(k, [a])
  }
  return [...groups.values()].sort(
    (a, b) =>
      a[0].date.localeCompare(b[0].date) ||
      a[0].start_time.localeCompare(b[0].start_time) ||
      a[0].faculty_id.localeCompare(b[0].faculty_id)
  )
}

export function detectDuplicateOverlaps(
  candidateAssignments: Assignment[],
  existingAssignments: Assignment[],
  existingLetters: Letter[]
): OverlapWarning[] {
  const letterMap = new Map(existingLetters.map((l) => [l.id, l]))
  const publishedExisting = existingAssignments.filter((a) => a.status === 'published')
  const warnings: OverlapWarning[] = []
  const seen = new Set<string>()

  for (const cand of candidateAssignments) {
    const match = publishedExisting.find(
      (ex) =>
        ex.roll === cand.roll &&
        ex.date === cand.date &&
        ex.start_time < cand.end_time &&
        ex.end_time > cand.start_time
    )
    if (match) {
      const key = `${cand.roll}|${cand.date}|${cand.period}|${match.letter_id}`
      if (!seen.has(key)) {
        seen.add(key)
        warnings.push({
          roll: cand.roll,
          date: cand.date,
          period: cand.period,
          existingLetterId: match.letter_id,
          existingReason: letterMap.get(match.letter_id)?.reason || match.reason,
        })
      }
    }
  }
  return warnings
}

export function detectTimetableConflicts(slots: Slot[]): TimetableConflict[] {
  const conflicts: TimetableConflict[] = []
  const byStudentDay = new Map<string, Slot[]>()

  for (const s of slots) {
    const k = `${s.roll}|${s.weekday}`
    const arr = byStudentDay.get(k)
    if (arr) arr.push(s)
    else byStudentDay.set(k, [s])
  }

  for (const list of byStudentDay.values()) {
    for (let i = 0; i < list.length; i++) {
      for (let j = i + 1; j < list.length; j++) {
        const a = list[i]
        const b = list[j]
        const dateOverlap = a.valid_from <= b.valid_to && b.valid_from <= a.valid_to
        const timeOverlap = a.start_time < b.end_time && b.start_time < a.end_time
        if (dateOverlap && timeOverlap) {
          conflicts.push({ roll: a.roll, weekday: a.weekday, slotA: a, slotB: b })
        }
      }
    }
  }
  return conflicts
}

export function getEffectiveLetterStatus(letter: Letter, today = day()): Letter['status'] {
  if (letter.status === 'revoked' || letter.status === 'draft') return letter.status
  if (letter.end_date < today) return 'expired'
  return 'published'
}
