import React, { useMemo, useState } from 'react'
import {
  Activity,
  AlertTriangle,
  BookOpen,
  Building2,
  CalendarDays,
  CheckCircle2,
  Download,
  FileText,
  Plus,
  Search,
  Settings as SettingsIcon,
  ShieldCheck,
  Trash2,
  UserCheck,
  Users,
} from 'lucide-react'
import type { AppState, CalendarEvent, Department, Profile, Student, SystemSettings } from '../../types/index.ts'
import { day, detectTimetableConflicts, getEffectiveLetterStatus } from '../../lib/cyfEngine.ts'
import { exportWorkbook, type ParsedWorkbookResult } from '../../lib/excelEngine.ts'
import { KpiCard } from '../../components/KpiCard.tsx'
import { ActivityBarChart, StatusDonutChart } from '../../components/AnalyticsCharts.tsx'
import { ExcelImportPage } from './ExcelImportPage.tsx'

interface AdminPagesProps {
  page: string
  profile: Profile
  state: AppState
  isDemo: boolean
  globalSearch: string
  onNavigate: (page: string) => void
  onCommitImport: (parsed: ParsedWorkbookResult) => Promise<void>
  onAddDepartment: (dept: Omit<Department, 'id' | 'hod_profile_id'>) => void
  onAddStudent: (student: Student) => void
  onAddCalendarEvent: (ev: Omit<CalendarEvent, 'id'>) => void
  onRemoveCalendarEvent: (id: string) => void
  onUpdateSettings: (partial: Partial<SystemSettings>) => void
  onResetDemo: () => void
  onToast: (msg: string) => void
}

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

const fmtDate = (d: string) =>
  d
    ? new Date(d.slice(0, 10) + 'T00:00:00').toLocaleDateString('en-IN', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      })
    : '—'

export const AdminPages: React.FC<AdminPagesProps> = ({
  page,
  state,
  isDemo,
  globalSearch,
  onNavigate,
  onCommitImport,
  onAddDepartment,
  onAddStudent,
  onAddCalendarEvent,
  onRemoveCalendarEvent,
  onUpdateSettings,
  onResetDemo,
  onToast,
}) => {
  const [query, setQuery] = useState('')
  const [deptFilter, setDeptFilter] = useState('ALL')
  const [selectedRoll, setSelectedRoll] = useState<string | null>(null)

  // Quick add forms
  const [newDept, setNewDept] = useState({ code: '', name: '', hod_name: '' })
  const [newStudent, setNewStudent] = useState({ roll: '', name: '', department: 'ECE', semester: 5, section: 'A' })
  const [newHoliday, setNewHoliday] = useState({ date: day(), title: '', department: 'ALL', is_holiday: true })
  const [reportType, setReportType] = useState<'department' | 'faculty' | 'student' | 'date'>('department')

  const today = day()
  const effectiveSearch = (query || globalSearch).trim().toLowerCase()

  const conflicts = useMemo(() => detectTimetableConflicts(state.slots), [state.slots])
  const activeLetters = useMemo(
    () => state.letters.filter((l) => l.status === 'published' && l.end_date >= today),
    [state.letters, today]
  )

  // 1. OVERVIEW
  if (page === 'Overview') {
    const deptAnalytics = state.departments.map((d) => ({
      label: d.code,
      count: state.letters.filter((l) => l.department === d.code).length,
      isHighlight: d.code === 'ECE',
    }))

    const monthCounts = state.letters.reduce<Record<string, number>>((acc, l) => {
      const m = l.start_date.slice(0, 7)
      acc[m] = (acc[m] || 0) + 1
      return acc
    }, {})
    const monthlyData = Object.entries(monthCounts)
      .sort(([a], [b]) => a.localeCompare(b))
      .slice(-6)
      .map(([m, count], idx, arr) => ({
        label: m,
        count,
        isHighlight: idx === arr.length - 1,
      }))

    const published = state.assignments.filter((a) => a.status === 'published').length
    const revoked = state.assignments.filter((a) => a.status === 'revoked').length
    const studentsWithoutSlots = state.students.filter(
      (s) => !state.slots.some((sl) => sl.roll === s.roll)
    ).length

    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="inline-flex items-center gap-1.5 text-xs font-bold text-[#7849eb] mb-1.5">
              <CalendarDays size={14} /> {fmtDate(today)} · Central Administration
            </p>
            <h1 className="text-2xl md:text-3xl font-extrabold tracking-tight">
              University Operations Overview
            </h1>
            <p className="text-sm text-[#858197] mt-1">
              Permission overview · Live academic metrics computed directly from university records.
            </p>
          </div>
          <button type="button" onClick={() => onNavigate('Excel Data Import')} className="btn-primary">
            <Download size={16} /> Import / Export Data
          </button>
        </div>

        {/* 6 Admin KPIs */}
        <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3.5">
          <KpiCard label="Total students" value={state.students.length} icon={Users} accent="purple" onClick={() => onNavigate('Student Database')} />
          <KpiCard label="Total faculty" value={state.faculty.length} icon={UserCheck} accent="mint" onClick={() => onNavigate('Staff Management')} />
          <KpiCard label="Departments" value={state.departments.length} icon={Building2} accent="violet" onClick={() => onNavigate('Departments')} />
          <KpiCard label="Permission letters" value={state.letters.length} icon={FileText} accent="teal" onClick={() => onNavigate('Permission Records')} />
          <KpiCard label="Active permissions" value={activeLetters.length} icon={ShieldCheck} accent="indigo" onClick={() => onNavigate('Permission Records')} />
          <KpiCard label="Student-period records" value={state.assignments.length} icon={Activity} accent="emerald" onClick={() => onNavigate('Reports')} />
        </div>

        <div className="grid lg:grid-cols-12 gap-4">
          <div className="lg:col-span-4">
            <ActivityBarChart
              title="Department-wise Permissions"
              subtitle="Letters issued per department"
              data={deptAnalytics}
            />
          </div>
          <div className="lg:col-span-4">
            <ActivityBarChart
              title="Monthly Permission Activity"
              subtitle="Published & recorded letters by month"
              data={monthlyData.length ? monthlyData : [{ label: today.slice(0, 7), count: 0 }]}
            />
          </div>
          <div className="lg:col-span-4">
            <StatusDonutChart
              title="Published vs Revoked"
              subtitle="University-wide student-period records"
              published={published}
              revoked={revoked}
            />
          </div>
        </div>

        <div className="grid lg:grid-cols-12 gap-5">
          {/* Data Validation Status */}
          <section className="card-surface p-6 lg:col-span-5 space-y-4">
            <h2 className="text-base font-bold">Data Validation & Health</h2>
            <div className="space-y-2.5 text-xs">
              <div className="flex items-center justify-between p-3 rounded-2xl bg-[#f7f5fc] dark:bg-[#241e3d]">
                <span>CYF Timetable Conflicts</span>
                <span className={`pill-badge ${conflicts.length ? 'bg-[#fcebf1] text-[#b43658]' : 'bg-[#e7f9f3] text-[#178a6b]'}`}>
                  {conflicts.length === 0 ? '0 Conflicts' : `${conflicts.length} Alert(s)`}
                </span>
              </div>
              <div className="flex items-center justify-between p-3 rounded-2xl bg-[#f7f5fc] dark:bg-[#241e3d]">
                <span>Students Without CYF Slots</span>
                <span className={`pill-badge ${studentsWithoutSlots ? 'bg-[#fff4e6] text-[#b46318]' : 'bg-[#e7f9f3] text-[#178a6b]'}`}>
                  {studentsWithoutSlots}
                </span>
              </div>
              <div className="flex items-center justify-between p-3 rounded-2xl bg-[#f7f5fc] dark:bg-[#241e3d]">
                <span>Active Academic Holidays</span>
                <strong className="font-bold">{state.holidays.length}</strong>
              </div>
              <div className="flex items-center justify-between p-3 rounded-2xl bg-[#f7f5fc] dark:bg-[#241e3d]">
                <span>Partial-Period Policy</span>
                <strong className="font-bold">≥ {state.settings.minOverlapMinutes} min overlap</strong>
              </div>
            </div>
          </section>

          {/* Recent Administrative Activity */}
          <section className="card-surface p-6 lg:col-span-7 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold">Recent Administrative Activity</h2>
              <button
                type="button"
                onClick={() => onNavigate('Audit Logs')}
                className="text-xs font-bold text-[#7849eb] hover:underline"
              >
                Full audit log
              </button>
            </div>
            <div className="divide-y divide-[#f1edf6] dark:divide-[#2a2444] text-xs">
              {state.audit.slice(0, 6).map((a) => (
                <div key={a.id} className="py-3 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <strong className="font-bold">{a.actor}</strong>{' '}
                    <span className="text-[#858197]">· {a.action}</span>
                    <p className="text-[#645d7a] dark:text-[#b7b0d1] truncate mt-0.5">{a.detail}</p>
                  </div>
                  <span className="text-[11px] text-[#9891ab] shrink-0">
                    {new Date(a.created_at).toLocaleDateString('en-IN')}
                  </span>
                </div>
              ))}
            </div>
          </section>
        </div>
      </div>
    )
  }

  // 2. DEPARTMENTS
  if (page === 'Departments') {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-extrabold">Departments</h1>
          <p className="text-sm text-[#858197] mt-1">Manage university academic departments and HOD assignments.</p>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault()
            if (!newDept.code.trim() || !newDept.name.trim()) return
            onAddDepartment({
              code: newDept.code.trim().toUpperCase(),
              name: newDept.name.trim(),
              hod_name: newDept.hod_name.trim() || 'Assigned HOD',
            })
            setNewDept({ code: '', name: '', hod_name: '' })
          }}
          className="card-surface p-5 grid sm:grid-cols-4 gap-3 items-end"
        >
          <label className="text-xs font-semibold">
            Code
            <input className="input-field mt-1" placeholder="MECH" value={newDept.code} onChange={(e) => setNewDept((d) => ({ ...d, code: e.target.value }))} required />
          </label>
          <label className="text-xs font-semibold sm:col-span-2">
            Department Name
            <input className="input-field mt-1" placeholder="Mechanical Engineering" value={newDept.name} onChange={(e) => setNewDept((d) => ({ ...d, name: e.target.value }))} required />
          </label>
          <button type="submit" className="btn-primary h-[42px]">
            <Plus size={15} /> Add Department
          </button>
        </form>

        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {state.departments.map((d) => (
            <div key={d.id} className="card-surface p-5 space-y-3">
              <div className="flex items-center justify-between">
                <span className="pill-badge bg-[#f2edfc] text-[#7849eb] font-bold">{d.code}</span>
                <span className="text-xs text-[#858197]">{d.hod_name}</span>
              </div>
              <h3 className="text-base font-bold">{d.name}</h3>
              <div className="grid grid-cols-3 gap-2 pt-2 border-t border-[#f0edf5] dark:border-[#2a2444] text-xs">
                <div>
                  <span className="text-[#858197]">Students</span>
                  <strong className="block text-sm">{state.students.filter((s) => s.department === d.code).length}</strong>
                </div>
                <div>
                  <span className="text-[#858197]">Faculty</span>
                  <strong className="block text-sm">{state.faculty.filter((f) => f.department === d.code).length}</strong>
                </div>
                <div>
                  <span className="text-[#858197]">Letters</span>
                  <strong className="block text-sm">{state.letters.filter((l) => l.department === d.code).length}</strong>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    )
  }

  // 3. STAFF MANAGEMENT
  if (page === 'Staff Management') {
    const filteredFaculty = state.faculty.filter(
      (f) =>
        (deptFilter === 'ALL' || f.department === deptFilter) &&
        (!effectiveSearch || [f.faculty_id, f.name, f.department, f.email].join(' ').toLowerCase().includes(effectiveSearch))
    )
    return (
      <div className="space-y-5">
        <div>
          <h1 className="text-2xl font-extrabold">Staff Management</h1>
          <p className="text-sm text-[#858197] mt-1">
            Authorized Admin, HOD, and Faculty directory. Public sign-ups and student accounts are strictly disabled.
          </p>
        </div>

        <div className="rounded-2xl bg-[#f2edfc] dark:bg-[#241e3d] p-4 text-xs text-[#4f3699] dark:text-[#cbb9ff]">
          <strong>Security Policy:</strong> In production Supabase mode, staff accounts are provisioned exclusively by authorized college IT administrators via the Supabase Authentication console and mapped in <code>public.profiles</code>. No end-user role selection is permitted.
        </div>

        <div className="flex flex-wrap gap-3">
          <div className="flex items-center gap-2 bg-white dark:bg-[#1c1830] border border-[#e6e1f2] dark:border-[#322b52] rounded-full px-4 py-2 flex-1 min-w-[200px]">
            <Search size={15} className="text-[#8e78c9]" />
            <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search faculty ID, name, email…" className="bg-transparent text-xs w-full focus:outline-none" />
          </div>
          <select value={deptFilter} onChange={(e) => setDeptFilter(e.target.value)} className="input-field !w-auto !rounded-full !py-2 !text-xs">
            <option value="ALL">All Departments</option>
            {state.departments.map((d) => <option key={d.code} value={d.code}>{d.code}</option>)}
          </select>
        </div>

        <div className="card-surface overflow-x-auto">
          <table className="w-full text-left text-sm min-w-[640px]">
            <thead>
              <tr className="bg-[#faf9fc] dark:bg-[#231e3b] text-[11px] uppercase text-[#7c7491]">
                <th className="py-3.5 px-5">Faculty ID</th>
                <th className="py-3.5 px-4">Name & Email</th>
                <th className="py-3.5 px-4">Department</th>
                <th className="py-3.5 px-4">Designation</th>
                <th className="py-3.5 px-4">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#f1edf6] dark:divide-[#2a2444]">
              {filteredFaculty.map((f) => (
                <tr key={f.id}>
                  <td className="py-3.5 px-5 font-mono font-bold text-[#7849eb]">{f.faculty_id}</td>
                  <td className="py-3.5 px-4">
                    <strong className="block">{f.name}</strong>
                    <span className="text-xs text-[#858197]">{f.email}</span>
                  </td>
                  <td className="py-3.5 px-4 font-semibold">{f.department}</td>
                  <td className="py-3.5 px-4 text-xs">{f.designation}</td>
                  <td className="py-3.5 px-4">
                    <span className="pill-badge bg-[#e7f9f3] text-[#178a6b]">Active</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    )
  }

  // 4. STUDENT DATABASE
  if (page === 'Student Database') {
    const filtered = state.students.filter(
      (s) =>
        (deptFilter === 'ALL' || s.department === deptFilter) &&
        (!effectiveSearch || [s.roll, s.name, s.department].join(' ').toLowerCase().includes(effectiveSearch))
    )
    const inspectedSlots = selectedRoll ? state.slots.filter((sl) => sl.roll === selectedRoll) : []

    return (
      <div className="space-y-5">
        <div>
          <h1 className="text-2xl font-extrabold">Student Database ({state.students.length})</h1>
          <p className="text-sm text-[#858197] mt-1">
            Staff-managed student directory. Click any student to inspect their individual CYF faculty selections.
          </p>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault()
            if (!newStudent.roll.trim() || !newStudent.name.trim()) return
            onAddStudent({
              roll: newStudent.roll.trim().toUpperCase(),
              name: newStudent.name.trim(),
              department: newStudent.department,
              semester: newStudent.semester,
              section: newStudent.section,
              status: 'active',
            })
            setNewStudent({ roll: '', name: '', department: newStudent.department, semester: 5, section: 'A' })
          }}
          className="card-surface p-5 grid sm:grid-cols-4 gap-3 items-end"
        >
          <label className="text-xs font-semibold">
            Roll Number
            <input className="input-field mt-1 font-mono" placeholder="DEMO151" value={newStudent.roll} onChange={(e) => setNewStudent((s) => ({ ...s, roll: e.target.value }))} required />
          </label>
          <label className="text-xs font-semibold">
            Full Name
            <input className="input-field mt-1" placeholder="Student Name" value={newStudent.name} onChange={(e) => setNewStudent((s) => ({ ...s, name: e.target.value }))} required />
          </label>
          <label className="text-xs font-semibold">
            Department
            <select className="input-field mt-1" value={newStudent.department} onChange={(e) => setNewStudent((s) => ({ ...s, department: e.target.value }))}>
              {state.departments.map((d) => <option key={d.code} value={d.code}>{d.code}</option>)}
            </select>
          </label>
          <button type="submit" className="btn-primary h-[42px]">
            <Plus size={15} /> Add Student
          </button>
        </form>

        <div className="flex flex-wrap gap-3">
          <div className="flex items-center gap-2 bg-white dark:bg-[#1c1830] border border-[#e6e1f2] dark:border-[#322b52] rounded-full px-4 py-2 flex-1 min-w-[200px]">
            <Search size={15} className="text-[#8e78c9]" />
            <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search roll number or student name…" className="bg-transparent text-xs w-full focus:outline-none" />
          </div>
          <select value={deptFilter} onChange={(e) => setDeptFilter(e.target.value)} className="input-field !w-auto !rounded-full !py-2 !text-xs">
            <option value="ALL">All Departments</option>
            {state.departments.map((d) => <option key={d.code} value={d.code}>{d.code}</option>)}
          </select>
        </div>

        {selectedRoll && (
          <div className="card-surface p-5 space-y-3 border-[#cbbaf7]">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold">Individual CYF Schedule for {selectedRoll}</h3>
              <button type="button" onClick={() => setSelectedRoll(null)} className="btn-secondary !py-1 !px-3 !text-xs">
                Close
              </button>
            </div>
            <div className="grid sm:grid-cols-3 gap-2.5 text-xs">
              {[...new Map(inspectedSlots.map((sl) => [`${sl.period}|${sl.course}`, sl])).values()].map((sl) => (
                <div key={sl.id} className="p-3 rounded-2xl bg-[#f7f5fc] dark:bg-[#241e3d]">
                  <strong className="block">{sl.course}</strong>
                  <span className="text-[#7849eb] font-semibold">{sl.faculty_name} ({sl.faculty_id})</span>
                  <span className="block text-[#858197] mt-0.5">{sl.period} · {sl.start_time}–{sl.end_time}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="card-surface overflow-x-auto">
          <table className="w-full text-left text-sm min-w-[580px]">
            <thead>
              <tr className="bg-[#faf9fc] dark:bg-[#231e3b] text-[11px] uppercase text-[#7c7491]">
                <th className="py-3.5 px-5">Roll Number</th>
                <th className="py-3.5 px-4">Student Name</th>
                <th className="py-3.5 px-4">Department</th>
                <th className="py-3.5 px-4">CYF Slots</th>
                <th className="py-3.5 px-5 text-right">Timetable</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#f1edf6] dark:divide-[#2a2444]">
              {filtered.slice(0, 60).map((s) => (
                <tr key={s.roll} className="hover:bg-[#faf8ff] dark:hover:bg-[#231d3d]/60">
                  <td className="py-3 px-5 font-mono font-bold">{s.roll}</td>
                  <td className="py-3 px-4 font-semibold">{s.name}</td>
                  <td className="py-3 px-4">{s.department}</td>
                  <td className="py-3 px-4">{state.slots.filter((x) => x.roll === s.roll).length}</td>
                  <td className="py-3 px-5 text-right">
                    <button type="button" onClick={() => setSelectedRoll(s.roll)} className="btn-secondary !py-1 !px-3 !text-xs">
                      View CYF
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {filtered.length > 60 && (
            <div className="p-3 text-center text-xs text-[#858197]">
              Showing first 60 of {filtered.length} matching students. Refine your search to filter further.
            </div>
          )}
        </div>
      </div>
    )
  }

  // 5. COURSE MANAGEMENT
  if (page === 'Course Management') {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-extrabold">Courses & CYF Offerings</h1>
          <p className="text-sm text-[#858197] mt-1">
            Each course supports multiple faculty offerings under Aditya University’s Choose Your Faculty system.
          </p>
        </div>

        <div className="grid md:grid-cols-2 gap-4">
          {state.courses.map((c) => {
            const offerings = state.courseOfferings.filter((o) => o.course_code === c.code)
            return (
              <div key={c.id} className="card-surface p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="pill-badge bg-[#f2edfc] text-[#7849eb] font-mono">{c.code}</span>
                  <span className="text-xs text-[#858197]">{c.department} · {c.credits} Credits</span>
                </div>
                <h3 className="text-base font-bold flex items-center gap-2">
                  <BookOpen size={17} className="text-[#7849eb]" /> {c.title}
                </h3>
                <div className="space-y-2 pt-2 border-t border-[#f0edf5] dark:border-[#2a2444]">
                  {offerings.map((o) => (
                    <div key={o.id} className="flex items-center justify-between text-xs bg-[#f7f5fc] dark:bg-[#241e3d] px-3 py-2 rounded-xl">
                      <span>
                        <strong>{o.faculty_name}</strong> ({o.faculty_id})
                      </span>
                      <span className="text-[#858197]">{o.section_code} · {o.academic_term}</span>
                    </div>
                  ))}
                </div>
              </div>
            )
          })}
        </div>
      </div>
    )
  }

  // 6. CYF TIMETABLES
  if (page === 'CYF Timetables') {
    const filteredSlots = state.slots.filter(
      (sl) =>
        !effectiveSearch ||
        [sl.roll, sl.faculty_id, sl.faculty_name, sl.course, sl.period]
          .join(' ')
          .toLowerCase()
          .includes(effectiveSearch)
    )
    return (
      <div className="space-y-5">
        <div>
          <h1 className="text-2xl font-extrabold">Individual CYF Timetables ({state.slots.length} slots)</h1>
          <p className="text-sm text-[#858197] mt-1">
            Every row maps an individual student to their chosen faculty member, course, weekday, and period.
          </p>
        </div>

        {conflicts.length > 0 ? (
          <div className="rounded-2xl bg-[#fff0f4] border border-[#f5d0dc] text-[#a43758] p-4 text-xs flex items-center gap-2">
            <AlertTriangle size={16} /> Detected {conflicts.length} overlapping timetable slot conflict(s).
          </div>
        ) : (
          <div className="rounded-2xl bg-[#e7f9f3] dark:bg-[#15352c] text-[#178a6b] dark:text-[#65e4bf] p-3.5 text-xs font-semibold flex items-center gap-2">
            <CheckCircle2 size={16} /> Zero timetable conflicts across all {state.slots.length} individual CYF slots.
          </div>
        )}

        <div className="flex items-center gap-2 bg-white dark:bg-[#1c1830] border border-[#e6e1f2] dark:border-[#322b52] rounded-full px-4 py-2 max-w-md">
          <Search size={15} className="text-[#8e78c9]" />
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search roll, faculty, course…" className="bg-transparent text-xs w-full focus:outline-none" />
        </div>

        <div className="card-surface overflow-x-auto">
          <table className="w-full text-left text-xs min-w-[680px]">
            <thead>
              <tr className="bg-[#faf9fc] dark:bg-[#231e3b] text-[11px] uppercase text-[#7c7491]">
                <th className="py-3 px-4">Student Roll</th>
                <th className="py-3 px-4">Course</th>
                <th className="py-3 px-4">Selected Faculty</th>
                <th className="py-3 px-4">Day & Period</th>
                <th className="py-3 px-4">Time</th>
                <th className="py-3 px-4">Validity</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#f1edf6] dark:divide-[#2a2444]">
              {filteredSlots.slice(0, 80).map((sl) => (
                <tr key={sl.id}>
                  <td className="py-3 px-4 font-mono font-bold">{sl.roll}</td>
                  <td className="py-3 px-4 font-semibold">{sl.course}</td>
                  <td className="py-3 px-4">{sl.faculty_name} ({sl.faculty_id})</td>
                  <td className="py-3 px-4">{WEEKDAYS[sl.weekday]} · {sl.period}</td>
                  <td className="py-3 px-4 font-mono">{sl.start_time}–{sl.end_time}</td>
                  <td className="py-3 px-4 text-[#858197]">{sl.valid_from} → {sl.valid_to}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    )
  }

  // 7. EXCEL DATA IMPORT
  if (page === 'Excel Data Import') {
    return <ExcelImportPage state={state} onCommitImport={onCommitImport} onToast={onToast} />
  }

  // 8. ACADEMIC CALENDAR
  if (page === 'Academic Calendar') {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-extrabold">Academic Calendar & Holidays</h1>
          <p className="text-sm text-[#858197] mt-1">
            Holiday dates are automatically excluded by the CYF mapping engine during multi-day permissions.
          </p>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault()
            if (!newHoliday.date || !newHoliday.title.trim()) return
            onAddCalendarEvent({
              date: newHoliday.date,
              title: newHoliday.title.trim(),
              event_type: newHoliday.is_holiday ? 'holiday' : 'event',
              department: newHoliday.department,
              is_holiday: newHoliday.is_holiday,
            })
            setNewHoliday({ date: day(), title: '', department: 'ALL', is_holiday: true })
          }}
          className="card-surface p-5 grid sm:grid-cols-4 gap-3 items-end"
        >
          <label className="text-xs font-semibold">
            Date
            <input type="date" className="input-field mt-1" value={newHoliday.date} onChange={(e) => setNewHoliday((h) => ({ ...h, date: e.target.value }))} required />
          </label>
          <label className="text-xs font-semibold">
            Event / Holiday Title
            <input className="input-field mt-1" placeholder="Pongal Holiday" value={newHoliday.title} onChange={(e) => setNewHoliday((h) => ({ ...h, title: e.target.value }))} required />
          </label>
          <label className="text-xs font-semibold">
            Type
            <select className="input-field mt-1" value={newHoliday.is_holiday ? 'holiday' : 'event'} onChange={(e) => setNewHoliday((h) => ({ ...h, is_holiday: e.target.value === 'holiday' }))}>
              <option value="holiday">Holiday (Exclude Classes)</option>
              <option value="event">Academic Event (Working)</option>
            </select>
          </label>
          <button type="submit" className="btn-primary h-[42px]">
            <Plus size={15} /> Add Date
          </button>
        </form>

        <div className="card-surface divide-y divide-[#f1edf6] dark:divide-[#2a2444]">
          {state.calendar
            .slice()
            .sort((a, b) => a.date.localeCompare(b.date))
            .map((ev) => (
              <div key={ev.id} className="p-4 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-full bg-[#f2edfc] dark:bg-[#2a224a] text-[#7849eb] flex items-center justify-center">
                    <CalendarDays size={18} />
                  </div>
                  <div>
                    <strong className="block text-sm font-bold">{ev.title}</strong>
                    <span className="text-xs text-[#858197]">{fmtDate(ev.date)} · Scope: {ev.department}</span>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <span className={`pill-badge ${ev.is_holiday ? 'bg-[#fcebf1] text-[#b43658]' : 'bg-[#e7f9f3] text-[#178a6b]'}`}>
                    {ev.is_holiday ? 'Holiday' : ev.event_type}
                  </span>
                  <button type="button" aria-label="Remove event" onClick={() => onRemoveCalendarEvent(ev.id)} className="p-2 rounded-full text-[#858197] hover:text-[#b43658] hover:bg-[#fff0f4]">
                    <Trash2 size={15} />
                  </button>
                </div>
              </div>
            ))}
        </div>
      </div>
    )
  }

  // 9. PERMISSION RECORDS
  if (page === 'Permission Records') {
    const filtered = state.letters.filter(
      (l) =>
        (deptFilter === 'ALL' || l.department === deptFilter) &&
        (!effectiveSearch || [l.reference_no, l.reason, l.authority, l.department, ...l.rolls].join(' ').toLowerCase().includes(effectiveSearch))
    )
    return (
      <div className="space-y-5">
        <div>
          <h1 className="text-2xl font-extrabold">University Permission Records</h1>
          <p className="text-sm text-[#858197] mt-1">Read-only university-wide oversight of all department-published permissions.</p>
        </div>
        <div className="flex flex-wrap gap-3">
          <div className="flex items-center gap-2 bg-white dark:bg-[#1c1830] border border-[#e6e1f2] dark:border-[#322b52] rounded-full px-4 py-2 flex-1 min-w-[200px]">
            <Search size={15} className="text-[#8e78c9]" />
            <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search reference, reason, roll…" className="bg-transparent text-xs w-full focus:outline-none" />
          </div>
          <select value={deptFilter} onChange={(e) => setDeptFilter(e.target.value)} className="input-field !w-auto !rounded-full !py-2 !text-xs">
            <option value="ALL">All Departments</option>
            {state.departments.map((d) => <option key={d.code} value={d.code}>{d.code}</option>)}
          </select>
        </div>

        <div className="card-surface overflow-x-auto">
          <table className="w-full text-left text-sm min-w-[680px]">
            <thead>
              <tr className="bg-[#faf9fc] dark:bg-[#231e3b] text-[11px] uppercase text-[#7c7491]">
                <th className="py-3.5 px-5">Dept</th>
                <th className="py-3.5 px-4">Permission & Authority</th>
                <th className="py-3.5 px-4">Window</th>
                <th className="py-3.5 px-4">Students</th>
                <th className="py-3.5 px-4">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#f1edf6] dark:divide-[#2a2444]">
              {filtered.map((l) => {
                const status = getEffectiveLetterStatus(l, today)
                return (
                  <tr key={l.id}>
                    <td className="py-3.5 px-5"><span className="pill-badge bg-[#f2edfc] text-[#7849eb]">{l.department}</span></td>
                    <td className="py-3.5 px-4">
                      <strong className="block">{l.reason}</strong>
                      <span className="text-xs text-[#858197]">{l.reference_no} · {l.authority}</span>
                    </td>
                    <td className="py-3.5 px-4 text-xs">
                      {fmtDate(l.start_date)} – {fmtDate(l.end_date)} ({l.start_time}–{l.end_time})
                    </td>
                    <td className="py-3.5 px-4 font-semibold">{l.rolls.length}</td>
                    <td className="py-3.5 px-4">
                      <span className={`pill-badge ${status === 'published' ? 'bg-[#e7f9f3] text-[#178a6b]' : status === 'revoked' ? 'bg-[#fcebf1] text-[#b43658]' : 'bg-[#f2f0f7] text-[#6d6685]'}`}>
                        {status}
                      </span>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </div>
    )
  }

  // 10. REPORTS
  if (page === 'Reports') {
    const deptSummary = state.departments.map((d) => ({
      Department: d.code,
      Students: state.students.filter((s) => s.department === d.code).length,
      Faculty: state.faculty.filter((f) => f.department === d.code).length,
      Letters: state.letters.filter((l) => l.department === d.code).length,
    }))
    const facSummary = Object.values(
      state.assignments.reduce<Record<string, { FacultyID: string; FacultyName: string; Periods: number; Students: number; _set: Set<string> }>>((acc, a) => {
        if (!acc[a.faculty_id]) acc[a.faculty_id] = { FacultyID: a.faculty_id, FacultyName: a.faculty_name, Periods: 0, Students: 0, _set: new Set() }
        acc[a.faculty_id].Periods++
        acc[a.faculty_id]._set.add(a.roll)
        acc[a.faculty_id].Students = acc[a.faculty_id]._set.size
        return acc
      }, {})
    ).map(({ _set, ...rest }) => rest)

    return (
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-extrabold">Administrative Reports</h1>
            <p className="text-sm text-[#858197] mt-1">Department-wise, Faculty-wise, Student-period, and Date-wise Excel reports.</p>
          </div>
          <button
            type="button"
            onClick={() =>
              exportWorkbook(
                {
                  DepartmentSummary: deptSummary,
                  FacultySummary: facSummary,
                  PermissionLetters: state.letters.map((l) => ({ ...l, rolls: l.rolls.join(', ') })),
                  StudentPeriods: state.assignments,
                },
                `AttendSync-University-Report-${today}.xlsx`
              )
            }
            className="btn-primary"
          >
            <Download size={15} /> Export Complete Report (.xlsx)
          </button>
        </div>

        <div className="flex flex-wrap gap-2">
          {([
            ['department', 'Department-wise'],
            ['faculty', 'Faculty-wise'],
            ['student', 'Student-period'],
            ['date', 'Date-wise'],
          ] as const).map(([k, label]) => (
            <button key={k} type="button" onClick={() => setReportType(k)} className={reportType === k ? 'btn-primary !py-2 !text-xs' : 'btn-secondary !py-2 !text-xs'}>
              {label}
            </button>
          ))}
        </div>

        <div className="card-surface overflow-x-auto">
          {reportType === 'department' && (
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="bg-[#faf9fc] dark:bg-[#231e3b] text-[11px] uppercase text-[#7c7491]">
                  <th className="py-3 px-5">Department</th>
                  <th className="py-3 px-4">Students</th>
                  <th className="py-3 px-4">Faculty</th>
                  <th className="py-3 px-4">Letters Issued</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#f1edf6] dark:divide-[#2a2444]">
                {deptSummary.map((r) => (
                  <tr key={r.Department}>
                    <td className="py-3.5 px-5 font-bold">{r.Department}</td>
                    <td className="py-3.5 px-4">{r.Students}</td>
                    <td className="py-3.5 px-4">{r.Faculty}</td>
                    <td className="py-3.5 px-4 font-bold text-[#7849eb]">{r.Letters}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {reportType === 'faculty' && (
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="bg-[#faf9fc] dark:bg-[#231e3b] text-[11px] uppercase text-[#7c7491]">
                  <th className="py-3 px-5">Faculty ID</th>
                  <th className="py-3 px-4">Faculty Name</th>
                  <th className="py-3 px-4">Unique Students</th>
                  <th className="py-3 px-4">Mapped Periods</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#f1edf6] dark:divide-[#2a2444]">
                {facSummary.map((r) => (
                  <tr key={r.FacultyID}>
                    <td className="py-3.5 px-5 font-mono font-semibold">{r.FacultyID}</td>
                    <td className="py-3.5 px-4 font-semibold">{r.FacultyName}</td>
                    <td className="py-3.5 px-4">{r.Students}</td>
                    <td className="py-3.5 px-4 font-bold text-[#7849eb]">{r.Periods}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {(reportType === 'student' || reportType === 'date') && (
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="bg-[#faf9fc] dark:bg-[#231e3b] text-[11px] uppercase text-[#7c7491]">
                  <th className="py-3 px-5">Date</th>
                  <th className="py-3 px-4">Roll</th>
                  <th className="py-3 px-4">Course & Period</th>
                  <th className="py-3 px-4">Faculty</th>
                  <th className="py-3 px-4">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#f1edf6] dark:divide-[#2a2444]">
                {state.assignments.slice(0, 100).map((a) => (
                  <tr key={a.id}>
                    <td className="py-3 px-5">{fmtDate(a.date)}</td>
                    <td className="py-3 px-4 font-mono font-semibold">{a.roll}</td>
                    <td className="py-3 px-4">{a.course} · {a.period}</td>
                    <td className="py-3 px-4">{a.faculty_name}</td>
                    <td className="py-3 px-4">
                      <span className={`pill-badge ${a.status === 'published' ? 'bg-[#e7f9f3] text-[#178a6b]' : 'bg-[#fcebf1] text-[#b43658]'}`}>
                        {a.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    )
  }

  // 11. AUDIT LOGS
  if (page === 'Audit Logs') {
    const filteredAudit = state.audit.filter(
      (a) => !effectiveSearch || [a.actor, a.action, a.detail, a.department || ''].join(' ').toLowerCase().includes(effectiveSearch)
    )
    return (
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-extrabold">University Audit Logs</h1>
            <p className="text-sm text-[#858197] mt-1">Tamper-evident record of all academic imports, publications, and revocations.</p>
          </div>
          <button
            type="button"
            onClick={() => exportWorkbook({ AuditLogs: state.audit }, `AttendSync-Audit-${today}.xlsx`)}
            className="btn-secondary"
          >
            <Download size={15} /> Export Audit (.xlsx)
          </button>
        </div>

        <div className="card-surface overflow-x-auto">
          <table className="w-full text-left text-sm min-w-[640px]">
            <thead>
              <tr className="bg-[#faf9fc] dark:bg-[#231e3b] text-[11px] uppercase text-[#7c7491]">
                <th className="py-3.5 px-5">Action</th>
                <th className="py-3.5 px-4">Actor</th>
                <th className="py-3.5 px-4">Dept</th>
                <th className="py-3.5 px-4">Details</th>
                <th className="py-3.5 px-5">Timestamp</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#f1edf6] dark:divide-[#2a2444]">
              {filteredAudit.map((a) => (
                <tr key={a.id}>
                  <td className="py-3.5 px-5">
                    <span className={`pill-badge ${a.action === 'Revoked' ? 'bg-[#fcebf1] text-[#b43658]' : 'bg-[#e7f9f3] text-[#178a6b]'}`}>
                      {a.action}
                    </span>
                  </td>
                  <td className="py-3.5 px-4 font-semibold">{a.actor}</td>
                  <td className="py-3.5 px-4 text-xs">{a.department || 'ALL'}</td>
                  <td className="py-3.5 px-4 text-xs text-[#645d7a] dark:text-[#b7b0d1]">{a.detail}</td>
                  <td className="py-3.5 px-5 text-xs text-[#858197] whitespace-nowrap">
                    {new Date(a.created_at).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    )
  }

  // 12. SETTINGS
  return (
    <div className="space-y-6 max-w-3xl">
      <div>
        <h1 className="text-2xl font-extrabold flex items-center gap-2">
          <SettingsIcon size={22} className="text-[#7849eb]" /> System Settings & Policy
        </h1>
        <p className="text-sm text-[#858197] mt-1">
          Configure university CYF partial-period eligibility policy, local PaddleOCR endpoint, and interface preferences.
        </p>
      </div>

      <section className="card-surface p-6 space-y-5">
        <div className="grid sm:grid-cols-2 gap-4">
          <label className="text-xs font-semibold">
            Partial-Period Minimum Overlap (minutes)
            <input
              type="number"
              min={1}
              max={60}
              className="input-field mt-1"
              value={state.settings.minOverlapMinutes}
              onChange={(e) => onUpdateSettings({ minOverlapMinutes: Math.max(1, Number(e.target.value) || 1) })}
            />
            <span className="text-[11px] font-normal text-[#858197] block mt-1">
              Set to 1 for any interval overlap, or e.g. 30 to require at least 30 minutes of class overlap.
            </span>
          </label>

          <label className="text-xs font-semibold">
            Maximum Permission Span (days)
            <input
              type="number"
              min={1}
              max={32}
              className="input-field mt-1"
              value={state.settings.maxPermissionDays}
              onChange={(e) => onUpdateSettings({ maxPermissionDays: Math.min(32, Math.max(1, Number(e.target.value) || 32)) })}
            />
          </label>
        </div>

        <label className="block text-xs font-semibold">
          Local PaddleOCR Service URL (On-Premise, No Cloud Keys)
          <input
            type="url"
            className="input-field mt-1 font-mono text-xs"
            value={state.settings.localOcrUrl}
            onChange={(e) => onUpdateSettings({ localOcrUrl: e.target.value })}
            placeholder="http://127.0.0.1:8001"
          />
        </label>

        <div className="flex items-center justify-between pt-3 border-t border-[#f0edf5] dark:border-[#2a2444]">
          <div>
            <strong className="text-sm font-bold block">Dark Mode Interface</strong>
            <span className="text-xs text-[#858197]">Switch between soft lavender-white light theme and deep violet dark theme.</span>
          </div>
          <button
            type="button"
            onClick={() => onUpdateSettings({ darkMode: !state.settings.darkMode })}
            className="btn-secondary"
          >
            {state.settings.darkMode ? 'Switch to Light' : 'Switch to Dark'}
          </button>
        </div>

        {isDemo && (
          <div className="flex items-center justify-between pt-3 border-t border-[#f0edf5] dark:border-[#2a2444]">
            <div>
              <strong className="text-sm font-bold block">Reset Synthetic Demo Data</strong>
              <span className="text-xs text-[#858197]">Restore the 3 departments, 20 faculty, 150 students, and sample permissions.</span>
            </div>
            <button type="button" onClick={onResetDemo} className="btn-danger">
              Reset Demo Data
            </button>
          </div>
        )}
      </section>
    </div>
  )
}
