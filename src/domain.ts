// Compatibility & convenience re-export barrel for AttendSync AI core domain logic.
export type {
  Role,
  Profile,
  Student,
  Slot,
  Draft,
  Letter,
  Assignment,
  Audit,
  AppState as State,
  Department,
  FacultyMember,
  Course,
  CourseOffering,
  StudentEnrollment,
  CalendarEvent,
  NotificationItem,
  SystemSettings,
  OcrExtractionResult,
  TimetableConflict,
  OverlapWarning,
} from './types/index.ts'

export {
  day,
  addDays,
  nextDay,
  cleanRolls,
  blankDraft,
  validDate,
  validTime,
  computeOverlapMinutes,
  validateDraft as validate,
  mapPeriods,
  groupPeriods,
  detectDuplicateOverlaps,
  detectTimetableConflicts,
  isRetrospectivePermission,
  getEffectiveLetterStatus,
} from './lib/cyfEngine.ts'

export { sampleRolls, demoProfiles, generateSyntheticState as seed } from './lib/syntheticData.ts'
