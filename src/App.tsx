import React, { useEffect, useMemo, useState } from 'react'
import {
  Activity,
  BarChart3,
  Bell,
  BookOpen,
  Building2,
  Calendar,
  CalendarClock,
  CalendarDays,
  CheckCircle2,
  Clock,
  FileCheck2,
  FileSpreadsheet,
  FileText,
  FileUp,
  History,
  LayoutDashboard,
  Settings,
  ShieldCheck,
  UserCheck,
  Users,
} from 'lucide-react'
import type {
  AppState,
  CalendarEvent,
  Department,
  Draft,
  Letter,
  NotificationItem,
  Profile,
  Role,
  Student,
  SystemSettings,
} from './types/index.ts'
import { day, mapPeriods } from './lib/cyfEngine.ts'
import { demoProfiles, generateSyntheticState } from './lib/syntheticData.ts'
import type { ParsedWorkbookResult } from './lib/excelEngine.ts'
import {
  acknowledgePeriod,
  adminDeleteCalendar,
  adminUpsertCalendar,
  adminUpsertDepartment,
  adminUpsertStudent,
  importAcademicBundle,
  loadProfile,
  loadState,
  markNotificationRead,
  publish,
  revoke,
  submitStaffAccessRequest,
  supabase,
} from './services/backend.ts'
import { DashboardLayout, type NavItem } from './layouts/DashboardLayout.tsx'
import { AiAssistantDrawer } from './components/AiAssistantDrawer.tsx'
import { LoginPage } from './pages/auth/LoginPage.tsx'
import { HodPages } from './pages/hod/HodPages.tsx'
import { FacultyPages } from './pages/faculty/FacultyPages.tsx'
import { AdminPages } from './pages/admin/AdminPages.tsx'

const STORAGE_KEY = 'attendsync-demo-v2'

const errMsg = (e: unknown): string =>
  e instanceof Error ? e.message : typeof e === 'object' && e && 'message' in e ? String((e as any).message) : String(e)

function loadDemoState(): AppState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return generateSyntheticState()
    const parsed = JSON.parse(raw) as AppState
    if (!parsed?.students?.length || !parsed?.departments?.length) return generateSyntheticState()
    return parsed
  } catch {
    return generateSyntheticState()
  }
}

const emptyLiveState = (): AppState => ({
  departments: [],
  faculty: [],
  staffProfiles: [],
  students: [],
  courses: [],
  courseOfferings: [],
  enrollments: [],
  slots: [],
  calendar: [],
  holidays: [],
  letters: [],
  assignments: [],
  notifications: [],
  audit: [],
  settings: {
    minOverlapMinutes: 1,
    maxPermissionDays: 32,
    localOcrUrl: import.meta.env.VITE_LOCAL_OCR_URL || 'http://127.0.0.1:8001',
    darkMode: false,
    notifyOnPublish: true,
    notifyOnRevoke: true,
  },
})

export function App() {
  const isDemo = !supabase
  const [state, setState] = useState<AppState>(() => (isDemo ? loadDemoState() : emptyLiveState()))
  const [profile, setProfile] = useState<Profile | null>(() => (isDemo ? demoProfiles[1] : null))
  const [page, setPage] = useState('Overview')
  const [globalSearch, setGlobalSearch] = useState('')
  const [toast, setToast] = useState('')
  const [authError, setAuthError] = useState('')
  const [busy, setBusy] = useState(false)
  const [installPrompt, setInstallPrompt] = useState<any>(null)
  const [aiOpen, setAiOpen] = useState(false)

  const showToast = (msg: string) => {
    setToast(msg)
    window.setTimeout(() => setToast((t) => (t === msg ? '' : t)), 4200)
  }

  // Persist demo state locally
  useEffect(() => {
    if (isDemo) {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(state))
      } catch {
        // Ignore storage quota errors
      }
    }
  }, [state, isDemo])

  // Sync dark mode class on <html>
  useEffect(() => {
    document.documentElement.classList.toggle('dark', Boolean(state.settings.darkMode))
  }, [state.settings.darkMode])

  // PWA beforeinstallprompt listener
  useEffect(() => {
    const handler = (e: Event) => {
      e.preventDefault()
      setInstallPrompt(e)
    }
    window.addEventListener('beforeinstallprompt', handler)
    return () => window.removeEventListener('beforeinstallprompt', handler)
  }, [])

  const refreshLive = async () => {
    if (!supabase) return
    const next = await loadState()
    setState((prev) => ({ ...next, settings: prev.settings }))
  }

  // Supabase Auth session + state listener
  useEffect(() => {
    if (!supabase) return
    supabase.auth.getSession().then(async ({ data }) => {
      if (data.session) {
        try {
          setProfile(await loadProfile())
          await refreshLive()
        } catch (e) {
          await submitStaffAccessRequest().catch(() => {})
          setAuthError(
            'Your access request has been submitted and is pending Admin approval. Please contact your college administrator or refresh after approval.'
          )
        }
      }
    })
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'SIGNED_OUT') {
        setProfile(null)
        setState(emptyLiveState())
      }
    })
    return () => subscription.unsubscribe()
  }, [])

  // Supabase Realtime subscriptions for permission_periods, assignments, and notifications
  useEffect(() => {
    if (!supabase || !profile) return
    const client = supabase
    const channel = client
      .channel('attendsync-realtime')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'permission_periods' }, () => {
        refreshLive().catch(console.warn)
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'assignments' }, () => {
        refreshLive().catch(console.warn)
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'notifications' }, () => {
        refreshLive().catch(console.warn)
      })
      .subscribe()

    return () => {
      void client.removeChannel(channel)
    }
  }, [profile?.id])

  const handleSignIn = async (email: string, password: string) => {
    if (!supabase) return
    setBusy(true)
    setAuthError('')
    try {
      const { error } = await supabase.auth.signInWithPassword({ email, password })
      if (error) throw error
      const p = await loadProfile()
      setProfile(p)
      await refreshLive()
      setPage('Overview')
    } catch (e) {
      setAuthError(errMsg(e))
    } finally {
      setBusy(false)
    }
  }

  const handleOAuthSignIn = async (provider: 'google' | 'azure') => {
    if (!supabase) return
    setBusy(true)
    setAuthError('')
    try {
      const { error } = await supabase.auth.signInWithOAuth({
        provider,
        options: { redirectTo: window.location.origin },
      })
      if (error) throw error
    } catch (e) {
      setAuthError(errMsg(e))
      setBusy(false)
    }
  }

  // Unread notifications for current faculty
  const unreadCount = useMemo(() => {
    if (!profile) return 0
    if (profile.role === 'faculty') {
      return state.notifications.filter((n) => n.faculty_id === profile.faculty_id && !n.is_read).length
    }
    return 0
  }, [state.notifications, profile])

  const navItems = useMemo<NavItem[]>(() => {
    if (!profile) return []
    if (profile.role === 'admin') {
      return [
        { id: 'Overview', label: 'Overview', icon: LayoutDashboard },
        { id: 'Departments', label: 'Departments', icon: Building2 },
        { id: 'Staff Management', label: 'Staff Management', icon: UserCheck },
        { id: 'Student Database', label: 'Student Database', icon: Users },
        { id: 'Course Management', label: 'Course Management', icon: BookOpen },
        { id: 'CYF Timetables', label: 'CYF Timetables', icon: CalendarClock },
        { id: 'Excel Data Import', label: 'Excel Data Import', icon: FileSpreadsheet },
        { id: 'Academic Calendar', label: 'Academic Calendar', icon: Calendar },
        { id: 'Permission Records', label: 'Permission Records', icon: FileText },
        { id: 'Reports', label: 'Reports', icon: BarChart3 },
        { id: 'Audit Logs', label: 'Audit Logs', icon: ShieldCheck },
        { id: 'Settings', label: 'Settings', icon: Settings },
      ]
    }
    if (profile.role === 'hod') {
      return [
        { id: 'Overview', label: 'Overview', icon: LayoutDashboard },
        { id: 'Upload Permission', label: 'Upload Permission', icon: FileUp },
        { id: 'Document Verification', label: 'Document Verification', icon: FileCheck2 },
        { id: 'Faculty Mapping', label: 'Faculty Mapping', icon: CalendarDays },
        { id: 'Active Permissions', label: 'Active Permissions', icon: Activity },
        { id: 'Permission History', label: 'Permission History', icon: History },
        { id: 'Reports', label: 'Reports', icon: BarChart3 },
        { id: 'Audit Logs', label: 'Audit Logs', icon: ShieldCheck },
      ]
    }
    return [
      { id: 'Overview', label: 'Overview', icon: LayoutDashboard },
      { id: "Today's Permissions", label: "Today's Permissions", icon: CalendarDays },
      { id: 'Upcoming Permissions', label: 'Upcoming Permissions', icon: Clock },
      { id: 'Period-wise View', label: 'Period-wise View', icon: CalendarClock },
      { id: 'Permission History', label: 'Permission History', icon: History },
      { id: 'Notifications', label: 'Notifications', icon: Bell, badge: unreadCount },
    ]
  }, [profile, unreadCount])

  if (!profile) {
    return (
      <LoginPage
        onSignIn={handleSignIn}
        onOAuthSignIn={handleOAuthSignIn}
        busy={busy}
        error={authError}
      />
    )
  }

  // ACTIONS
  const handleCopyRolls = async (rolls: string[]) => {
    try {
      await navigator.clipboard.writeText([...new Set(rolls)].join('\n'))
      showToast(`Copied ${rolls.length} roll number(s) to clipboard.`)
    } catch {
      showToast('Clipboard unavailable; please select and copy manually.')
    }
  }

  const handleCopySingleRoll = async (roll: string) => {
    try {
      await navigator.clipboard.writeText(roll)
      showToast(`Copied ${roll} to clipboard.`)
    } catch {
      showToast(`Roll: ${roll}`)
    }
  }

  const handlePublishPermission = async (
    draft: Draft,
    filePath: string | null,
    fileSha256: string | null
  ) => {
    if (profile.role !== 'hod') throw new Error('Only HODs can publish permissions.')
    if (isDemo) {
      const id = crypto.randomUUID()
      const nowIso = new Date().toISOString()
      const letter: Letter = {
        ...draft,
        id,
        reference_no: draft.reference_no || `AU/${profile.department}/2026/PERM-${Math.floor(100 + Math.random() * 899)}`,
        department: profile.department,
        status: 'published',
        created_at: nowIso,
        verified_by: profile.name,
        verified_at: nowIso,
        path: filePath,
        document_sha256: fileSha256,
        created_by: profile.id,
      }
      const mapped = mapPeriods(
        draft,
        state.slots,
        state.holidays,
        id,
        { minOverlapMinutes: state.settings.minOverlapMinutes, department: profile.department },
        state.calendar
      )
      const affectedFacIds = [...new Set(mapped.map((m) => m.faculty_id))]
      const newNotifs: NotificationItem[] = affectedFacIds.map((fid) => {
        const facRows = mapped.filter((m) => m.faculty_id === fid)
        return {
          id: crypto.randomUUID(),
          faculty_id: fid,
          letter_id: id,
          type: 'permission_published',
          title: 'New Approved Attendance Permission',
          message: `${new Set(facRows.map((x) => x.roll)).size} student(s) across ${facRows.length} class period(s) have HOD-verified permission (${draft.start_date} to ${draft.end_date}).`,
          is_read: false,
          read_at: null,
          created_at: nowIso,
        }
      })

      setState((prev) => ({
        ...prev,
        letters: [letter, ...prev.letters],
        assignments: [...mapped, ...prev.assignments],
        notifications: [...newNotifs, ...prev.notifications],
        audit: [
          {
            id: crypto.randomUUID(),
            actor: profile.name,
            actor_role: 'hod',
            department: profile.department,
            action: 'Published',
            entity_type: 'permission_letter',
            entity_id: id,
            detail: `${letter.reference_no} — ${draft.reason} (${draft.rolls.length} students → ${affectedFacIds.length} faculty)`,
            created_at: nowIso,
          },
          ...prev.audit,
        ],
      }))
    } else {
      await publish(draft, filePath, fileSha256, state.settings.minOverlapMinutes)
      await refreshLive()
    }
    showToast('Permission published & distributed to affected CYF faculty.')
    setPage('Permission History')
  }

  const handleRevokePermission = async (letter: Letter, reason: string) => {
    if (profile.role !== 'hod') return
    if (isDemo) {
      const nowIso = new Date().toISOString()
      const affectedFacIds = [
        ...new Set(state.assignments.filter((a) => a.letter_id === letter.id).map((a) => a.faculty_id)),
      ]
      const revokeNotifs: NotificationItem[] = affectedFacIds.map((fid) => ({
        id: crypto.randomUUID(),
        faculty_id: fid,
        letter_id: letter.id,
        type: 'permission_revoked',
        title: 'Attendance Permission Revoked',
        message: `An HOD-verified permission affecting your classes was revoked. Reason: ${reason}`,
        is_read: false,
        read_at: null,
        created_at: nowIso,
      }))

      setState((prev) => ({
        ...prev,
        letters: prev.letters.map((l) =>
          l.id === letter.id
            ? { ...l, status: 'revoked', revoked_at: nowIso, revocation_reason: reason }
            : l
        ),
        assignments: prev.assignments.map((a) =>
          a.letter_id === letter.id ? { ...a, status: 'revoked' } : a
        ),
        notifications: [...revokeNotifs, ...prev.notifications],
        audit: [
          {
            id: crypto.randomUUID(),
            actor: profile.name,
            actor_role: 'hod',
            department: profile.department,
            action: 'Revoked',
            entity_type: 'permission_letter',
            entity_id: letter.id,
            detail: `${letter.reference_no || letter.reason} — ${reason}`,
            created_at: nowIso,
          },
          ...prev.audit,
        ],
      }))
    } else {
      await revoke(letter.id, reason)
      await refreshLive()
    }
    showToast('Permission revoked. Affected faculty have been notified.')
  }

  const handleCommitImport = async (parsed: ParsedWorkbookResult) => {
    if (profile.role !== 'admin') return
    if (isDemo) {
      const mergeBy = <T,>(a: T[], b: T[], keyFn: (x: T) => string) => [
        ...new Map([...a, ...b].map((x) => [keyFn(x), x])).values(),
      ]
      setState((prev) => {
        const nextCal = mergeBy(prev.calendar, parsed.holidays, (c) => c.date)
        return {
          ...prev,
          departments: mergeBy(prev.departments, parsed.departments, (d) => d.code),
          faculty: mergeBy(prev.faculty, parsed.faculty, (f) => f.faculty_id),
          students: mergeBy(prev.students, parsed.students, (s) => s.roll),
          courses: mergeBy(prev.courses, parsed.courses, (c) => c.code),
          courseOfferings: mergeBy(prev.courseOfferings, parsed.courseOfferings, (o) => o.offering_code),
          enrollments: mergeBy(prev.enrollments, parsed.enrollments, (e) => e.id),
          slots: mergeBy(prev.slots, parsed.slots, (s) => s.id),
          calendar: nextCal,
          holidays: nextCal.filter((c) => c.is_holiday).map((c) => c.date),
          audit: [
            {
              id: crypto.randomUUID(),
              actor: profile.name,
              actor_role: 'admin',
              department: 'ALL',
              action: 'Imported',
              entity_type: 'academic_data',
              detail: `Bulk Excel import: ${parsed.students.length} students, ${parsed.slots.length} CYF slots, ${parsed.faculty.length} faculty`,
              created_at: new Date().toISOString(),
            },
            ...prev.audit,
          ],
        }
      })
    } else if (supabase) {
      await importAcademicBundle({
        departments: parsed.departments,
        faculty: parsed.faculty,
        students: parsed.students,
        courses: parsed.courses,
        slots: parsed.slots,
        holidays: parsed.holidays,
      })
      await refreshLive()
    }
    showToast('Workbook imported successfully.')
  }

  const handleAcknowledgePeriods = (periodIds: string[]) => {
    const nowIso = new Date().toISOString()
    setState((prev) => ({
      ...prev,
      assignments: prev.assignments.map((a) =>
        periodIds.includes(a.id) ? { ...a, acknowledged_at: nowIso } : a
      ),
    }))
    if (!isDemo) {
      periodIds.forEach((id) => void acknowledgePeriod(id))
    }
    showToast('Read receipt recorded.')
  }

  const handleMarkNotificationRead = (id: string) => {
    const nowIso = new Date().toISOString()
    setState((prev) => ({
      ...prev,
      notifications: prev.notifications.map((n) =>
        n.id === id ? { ...n, is_read: true, read_at: nowIso } : n
      ),
    }))
    if (!isDemo) void markNotificationRead(id)
  }

  const handleMarkAllNotificationsRead = () => {
    const nowIso = new Date().toISOString()
    const unreadIds = state.notifications
      .filter((n) => n.faculty_id === profile.faculty_id && !n.is_read)
      .map((n) => n.id)
    setState((prev) => ({
      ...prev,
      notifications: prev.notifications.map((n) =>
        unreadIds.includes(n.id) ? { ...n, is_read: true, read_at: nowIso } : n
      ),
    }))
    if (!isDemo) unreadIds.forEach((id) => void markNotificationRead(id))
    showToast('All notifications marked as read.')
  }

  const handleUpdateSettings = (partial: Partial<SystemSettings>) => {
    setState((prev) => ({ ...prev, settings: { ...prev.settings, ...partial } }))
  }

  const handleResetDemo = () => {
    setState(generateSyntheticState())
    setPage('Overview')
    showToast('Synthetic demo data restored.')
  }

  const handleSwitchDemoRole = (role: Role) => {
    if (!isDemo) return // Never available in production
    const nextProfile = demoProfiles.find((p) => p.role === role)
    if (nextProfile) {
      setProfile(nextProfile)
      setPage('Overview')
      setGlobalSearch('')
    }
  }

  return (
    <>
      <DashboardLayout
        profile={profile}
        navItems={navItems}
        activePage={page}
        onNavigate={(p) => {
          setPage(p)
          setGlobalSearch('')
        }}
        isDemo={isDemo}
        onSwitchDemoRole={handleSwitchDemoRole}
        onResetOrSignOut={() => {
          if (isDemo) handleResetDemo()
          else void supabase?.auth.signOut()
        }}
        unreadCount={unreadCount}
        onBellClick={() =>
          setPage(
            profile.role === 'faculty'
              ? 'Notifications'
              : profile.role === 'hod'
                ? 'Faculty Mapping'
                : 'Audit Logs'
          )
        }
        darkMode={state.settings.darkMode}
        onToggleDarkMode={() => handleUpdateSettings({ darkMode: !state.settings.darkMode })}
        globalSearch={globalSearch}
        onGlobalSearchChange={setGlobalSearch}
        installPrompt={installPrompt}
        onInstallApp={async () => {
          if (!installPrompt) return
          await installPrompt.prompt()
          setInstallPrompt(null)
        }}
        onOpenAiAssistant={() => setAiOpen(true)}
      >
        {profile.role === 'hod' && (
          <HodPages
            page={page}
            profile={profile}
            state={state}
            isDemo={isDemo}
            globalSearch={globalSearch}
            onNavigate={setPage}
            onPublish={handlePublishPermission}
            onRevoke={handleRevokePermission}
            onCopyRolls={handleCopyRolls}
            onToast={showToast}
          />
        )}

        {profile.role === 'faculty' && (
          <FacultyPages
            page={page}
            profile={profile}
            state={state}
            globalSearch={globalSearch}
            onNavigate={setPage}
            onCopyRolls={handleCopyRolls}
            onCopySingleRoll={handleCopySingleRoll}
            onAcknowledgePeriods={handleAcknowledgePeriods}
            onMarkNotificationRead={handleMarkNotificationRead}
            onMarkAllNotificationsRead={handleMarkAllNotificationsRead}
            onUpdateNotificationPrefs={(prefs) => handleUpdateSettings(prefs)}
          />
        )}

        {profile.role === 'admin' && (
          <AdminPages
            page={page}
            profile={profile}
            state={state}
            isDemo={isDemo}
            globalSearch={globalSearch}
            onNavigate={setPage}
            onCommitImport={handleCommitImport}
            onAddDepartment={(dept: Omit<Department, 'id' | 'hod_profile_id'>) => {
              if (!isDemo) {
                void adminUpsertDepartment(dept.code, dept.name)
                  .then(() => refreshLive())
                  .then(() => showToast(`Department ${dept.code} saved.`))
                  .catch((e) => showToast(errMsg(e)))
                return
              }
              setState((prev) => ({
                ...prev,
                departments: [
                  ...prev.departments.filter((d) => d.code !== dept.code),
                  { ...dept, id: `dept-${dept.code.toLowerCase()}`, hod_profile_id: null },
                ],
                audit: [
                  {
                    id: crypto.randomUUID(),
                    actor: profile.name,
                    actor_role: 'admin',
                    department: 'ALL',
                    action: 'Added Department',
                    detail: `${dept.code} — ${dept.name}`,
                    created_at: new Date().toISOString(),
                  },
                  ...prev.audit,
                ],
              }))
              showToast(`Department ${dept.code} saved.`)
            }}
            onAddStudent={(student: Student) => {
              if (!isDemo) {
                void adminUpsertStudent(student)
                  .then(() => refreshLive())
                  .then(() => showToast(`Student ${student.roll} saved.`))
                  .catch((e) => showToast(errMsg(e)))
                return
              }
              setState((prev) => ({
                ...prev,
                students: [
                  student,
                  ...prev.students.filter((s) => s.roll !== student.roll),
                ],
                audit: [
                  {
                    id: crypto.randomUUID(),
                    actor: profile.name,
                    actor_role: 'admin',
                    department: student.department,
                    action: 'Added Student',
                    detail: `${student.roll} (${student.name})`,
                    created_at: new Date().toISOString(),
                  },
                  ...prev.audit,
                ],
              }))
              showToast(`Student ${student.roll} saved.`)
            }}
            onAddCalendarEvent={(ev: Omit<CalendarEvent, 'id'>) => {
              if (!isDemo) {
                void adminUpsertCalendar(ev)
                  .then(() => refreshLive())
                  .then(() => showToast(`Calendar date ${ev.date} saved.`))
                  .catch((e) => showToast(errMsg(e)))
                return
              }
              const newEv: CalendarEvent = { ...ev, id: `cal-${crypto.randomUUID().slice(0, 8)}` }
              setState((prev) => {
                const nextCal = [...prev.calendar.filter((c) => c.date !== ev.date), newEv]
                return {
                  ...prev,
                  calendar: nextCal,
                  holidays: nextCal.filter((c) => c.is_holiday).map((c) => c.date),
                }
              })
              showToast(`Calendar date ${ev.date} saved.`)
            }}
            onRemoveCalendarEvent={(id: string) => {
              if (!isDemo) {
                void adminDeleteCalendar(id)
                  .then(() => refreshLive())
                  .then(() => showToast('Calendar date removed.'))
                  .catch((e) => showToast(errMsg(e)))
                return
              }
              setState((prev) => {
                const nextCal = prev.calendar.filter((c) => c.id !== id)
                return {
                  ...prev,
                  calendar: nextCal,
                  holidays: nextCal.filter((c) => c.is_holiday).map((c) => c.date),
                }
              })
              showToast('Calendar date removed.')
            }}
            onUpdateSettings={handleUpdateSettings}
            onResetDemo={handleResetDemo}
            onToast={showToast}
          />
        )}
      </DashboardLayout>

      <AiAssistantDrawer
        open={aiOpen}
        onClose={() => setAiOpen(false)}
        profile={profile}
        state={state}
        availablePages={navItems.map((n) => n.id)}
        onNavigate={(p) => {
          setPage(p)
          setGlobalSearch('')
        }}
        onCopyRolls={handleCopyRolls}
      />

      {toast && (
        <div
          role="status"
          className="fixed right-5 bottom-5 z-50 rounded-2xl bg-[#322050] text-white px-4 py-3 shadow-xl flex items-center gap-2.5 text-xs font-semibold max-w-[calc(100vw-40px)]"
        >
          <CheckCircle2 size={17} className="text-[#2dc49a] shrink-0" />
          <span>{toast}</span>
        </div>
      )}
    </>
  )
}

export default App
