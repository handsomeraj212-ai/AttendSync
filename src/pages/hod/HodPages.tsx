import React, { useMemo, useState } from 'react'
import {
  Activity,
  ArrowRight,
  CalendarDays,
  CheckCircle2,
  Download,
  FileCheck2,
  FileText,
  FileUp,
  Search,
  ShieldCheck,
  Users,
  XCircle,
} from 'lucide-react'
import type { AppState, Draft, Letter, Profile } from '../../types/index.ts'
import { addDays, day, getEffectiveLetterStatus, groupPeriods } from '../../lib/cyfEngine.ts'
import { exportWorkbook } from '../../lib/excelEngine.ts'
import { getSignedDocumentUrl } from '../../services/backend.ts'
import { KpiCard } from '../../components/KpiCard.tsx'
import { ActivityBarChart, StatusDonutChart } from '../../components/AnalyticsCharts.tsx'
import { PeriodCard } from '../../components/PeriodCard.tsx'
import { UploadPermissionWizard } from './UploadPermissionWizard.tsx'

interface HodPagesProps {
  page: string
  profile: Profile
  state: AppState
  isDemo: boolean
  globalSearch: string
  onNavigate: (page: string) => void
  onPublish: (draft: Draft, filePath: string | null, fileSha256: string | null) => Promise<void>
  onRevoke: (letter: Letter, reason: string) => Promise<void>
  onCopyRolls: (rolls: string[]) => void
  onToast: (msg: string) => void
}

const fmtDate = (d: string) =>
  d
    ? new Date(d.slice(0, 10) + 'T00:00:00').toLocaleDateString('en-IN', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      })
    : '—'

export const HodPages: React.FC<HodPagesProps> = ({
  page,
  profile,
  state,
  isDemo,
  globalSearch,
  onNavigate,
  onPublish,
  onRevoke,
  onCopyRolls,
  onToast,
}) => {
  const [query, setQuery] = useState('')
  const [dateFilter, setDateFilter] = useState<'today' | 'upcoming' | 'all' | 'date'>('today')
  const [selectedDate, setSelectedDate] = useState(day())
  const [reportTab, setReportTab] = useState<'faculty' | 'student' | 'date'>('faculty')

  const effectiveSearch = (query || globalSearch).trim().toLowerCase()
  const today = day()

  const deptLetters = useMemo(
    () => state.letters.filter((l) => l.department === profile.department),
    [state.letters, profile.department]
  )

  const deptLetterIds = useMemo(() => new Set(deptLetters.map((l) => l.id)), [deptLetters])

  const deptAssignments = useMemo(
    () => state.assignments.filter((a) => deptLetterIds.has(a.letter_id)),
    [state.assignments, deptLetterIds]
  )

  const todayPublished = useMemo(
    () => deptAssignments.filter((a) => a.date === today && a.status === 'published'),
    [deptAssignments, today]
  )

  const upcomingLetters = useMemo(
    () => deptLetters.filter((l) => l.status === 'published' && l.start_date > today),
    [deptLetters, today]
  )

  const activeLetters = useMemo(
    () => deptLetters.filter((l) => l.status === 'published' && l.end_date >= today),
    [deptLetters, today]
  )

  const sevenDayData = useMemo(() => {
    return Array.from({ length: 7 }, (_, i) => {
      const dateStr = addDays(today, i - 6)
      const dt = new Date(dateStr + 'T12:00:00Z')
      return {
        date: dateStr,
        label: dt.toLocaleDateString('en-IN', { weekday: 'short', timeZone: 'UTC' }),
        count: deptAssignments.filter((a) => a.date === dateStr && a.status === 'published').length,
        isHighlight: i === 6,
      }
    })
  }, [deptAssignments, today])

  const publishedCount = deptAssignments.filter((a) => a.status === 'published').length
  const revokedCount = deptAssignments.filter((a) => a.status === 'revoked').length

  const handleRevokeClick = (l: Letter) => {
    const reason = window.prompt('Enter revocation reason (recorded in audit log):', 'Revoked by HOD')
    if (reason === null) return
    void onRevoke(l, reason.trim() || 'Revoked by HOD')
  }

  const renderLettersTable = (letters: Letter[]) => {
    const filtered = letters.filter(
      (l) =>
        !effectiveSearch ||
        [l.reference_no, l.reason, l.authority, ...l.rolls]
          .join(' ')
          .toLowerCase()
          .includes(effectiveSearch)
    )
    return (
      <div className="card-surface overflow-x-auto">
        <table className="w-full text-left border-collapse min-w-[680px]">
          <thead>
            <tr className="bg-[#faf9fc] dark:bg-[#231e3b] text-[11px] font-bold uppercase tracking-wider text-[#7c7491]">
              <th className="py-3.5 px-5">Permission & Authority</th>
              <th className="py-3.5 px-4">Date & Time</th>
              <th className="py-3.5 px-4">Students</th>
              <th className="py-3.5 px-4">Source</th>
              <th className="py-3.5 px-4">Status</th>
              <th className="py-3.5 px-5 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#f1edf6] dark:divide-[#2a2444] text-sm">
            {filtered.map((l) => {
              const effStatus = getEffectiveLetterStatus(l, today)
              return (
                <tr key={l.id} className="hover:bg-[#faf8ff] dark:hover:bg-[#231d3d]/60">
                  <td className="py-4 px-5">
                    <strong className="block font-bold">{l.reason}</strong>
                    <span className="text-xs text-[#858197]">
                      {l.reference_no ? `${l.reference_no} · ` : ''}
                      {l.authority} · Approved {fmtDate(l.approval_date)}
                    </span>
                  </td>
                  <td className="py-4 px-4 whitespace-nowrap text-xs">
                    <strong className="block">
                      {fmtDate(l.start_date)}
                      {l.start_date !== l.end_date ? ` – ${fmtDate(l.end_date)}` : ''}
                    </strong>
                    <span className="text-[#858197]">
                      {l.start_time.slice(0, 5)}–{l.end_time.slice(0, 5)}
                    </span>
                  </td>
                  <td className="py-4 px-4 font-semibold">{l.rolls.length}</td>
                  <td className="py-4 px-4">
                    <span className="pill-badge bg-[#f4f1fb] dark:bg-[#2a2347] text-[#6a54a6] dark:text-[#c7b3ff]">
                      {(l.extraction_mode || 'manual').replace('_', ' ')}
                    </span>
                  </td>
                  <td className="py-4 px-4">
                    <span
                      className={`pill-badge ${
                        effStatus === 'published'
                          ? 'bg-[#e7f9f3] text-[#178a6b]'
                          : effStatus === 'revoked'
                            ? 'bg-[#fcebf1] text-[#b43658]'
                            : 'bg-[#f2f0f7] text-[#6d6685]'
                      }`}
                    >
                      {effStatus}
                    </span>
                  </td>
                  <td className="py-4 px-5 text-right space-x-2 whitespace-nowrap">
                    {!isDemo && l.path && l.created_by === profile.id && (
                      <button
                        type="button"
                        onClick={() =>
                          void getSignedDocumentUrl(l.path!)
                            .then((url) => window.open(url, '_blank', 'noopener,noreferrer'))
                            .catch((e) => onToast(e instanceof Error ? e.message : String(e)))
                        }
                        className="btn-secondary !py-1.5 !px-3 !text-xs"
                      >
                        Original
                      </button>
                    )}
                    {l.status === 'published' && (
                      <button
                        type="button"
                        onClick={() => handleRevokeClick(l)}
                        className="btn-danger !py-1.5 !px-3 !text-xs"
                      >
                        <XCircle size={14} /> Revoke
                      </button>
                    )}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
        {!filtered.length && (
          <div className="p-10 text-center text-xs text-[#858197]">No permission letters match your filter.</div>
        )}
      </div>
    )
  }

  // 1. OVERVIEW
  if (page === 'Overview') {
    const greeting = (() => {
      const hour = Number(
        new Intl.DateTimeFormat('en-GB', {
          timeZone: 'Asia/Kolkata',
          hour: 'numeric',
          hourCycle: 'h23',
        }).format(new Date())
      )
      return hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening'
    })()

    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="inline-flex items-center gap-1.5 text-xs font-bold text-[#7849eb] mb-1.5">
              <CalendarDays size={14} /> {fmtDate(today)} · {profile.department} Department
            </p>
            <h1 className="text-2xl md:text-3xl font-extrabold tracking-tight">
              {greeting}, {profile.name.split(' ').slice(-1)[0]}.
            </h1>
            <p className="text-sm text-[#858197] mt-1">
              Permission overview · Verify and distribute approved permissions to individual CYF faculty.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('Upload Permission')}
            className="btn-primary"
          >
            <FileUp size={17} /> Upload permission
          </button>
        </div>

        {/* 5 HOD KPIs */}
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-3.5">
          <KpiCard
            label="Active permissions"
            value={activeLetters.length}
            icon={FileText}
            accent="purple"
            onClick={() => onNavigate('Active Permissions')}
          />
          <KpiCard
            label="Students today"
            value={new Set(todayPublished.map((a) => a.roll)).size}
            icon={Users}
            accent="mint"
          />
          <KpiCard
            label="Affected faculty"
            value={new Set(todayPublished.map((a) => a.faculty_id)).size}
            icon={ShieldCheck}
            accent="violet"
          />
          <KpiCard
            label="Affected periods today"
            value={groupPeriods(todayPublished).length}
            icon={CalendarDays}
            accent="teal"
          />
          <KpiCard
            label="Total published"
            value={deptLetters.filter((l) => l.status === 'published').length}
            icon={Activity}
            accent="emerald"
          />
        </div>

        {/* Analytics */}
        <div className="grid lg:grid-cols-12 gap-4">
          <div className="lg:col-span-8">
            <ActivityBarChart
              title="7-Day Permission Activity"
              subtitle="Approved student-period records in your department"
              rangeLabel={`${fmtDate(sevenDayData[0].date)} — ${fmtDate(sevenDayData[6].date)}`}
              data={sevenDayData}
              onBarClick={(item) => {
                if (item.date) {
                  setSelectedDate(item.date)
                  setDateFilter('date')
                  onNavigate('Faculty Mapping')
                }
              }}
            />
          </div>
          <div className="lg:col-span-4">
            <StatusDonutChart
              title="Publication vs Revocation"
              subtitle="Department student-period records"
              published={publishedCount}
              revoked={revokedCount}
            />
          </div>
        </div>

        {/* Today's Faculty-wise Distribution */}
        <div>
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-lg font-bold">Today’s Faculty-Wise Distribution</h2>
            <button
              type="button"
              onClick={() => onNavigate('Faculty Mapping')}
              className="text-xs font-bold text-[#7849eb] inline-flex items-center gap-1 hover:underline"
            >
              View all <ArrowRight size={14} />
            </button>
          </div>
          <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-4">
            {groupPeriods(todayPublished).length ? (
              groupPeriods(todayPublished).map((g, idx) => (
                <PeriodCard key={idx} group={g} role="hod" onCopyRolls={onCopyRolls} />
              ))
            ) : (
              <div className="card-surface p-8 text-center text-xs text-[#858197] col-span-full">
                No active faculty-period permissions scheduled for today.
              </div>
            )}
          </div>
        </div>

        {/* Upcoming & Recent Letters */}
        <div className="grid lg:grid-cols-12 gap-5">
          <div className="lg:col-span-4 card-surface p-5 space-y-3">
            <h2 className="text-base font-bold">Upcoming Permissions</h2>
            {upcomingLetters.length ? (
              upcomingLetters.map((l) => (
                <div
                  key={l.id}
                  className="p-3.5 rounded-2xl bg-[#f7f5fc] dark:bg-[#241e3d] text-xs space-y-1"
                >
                  <strong className="block text-sm">{l.reason}</strong>
                  <p className="text-[#858197]">
                    {fmtDate(l.start_date)} – {fmtDate(l.end_date)} · {l.rolls.length} students
                  </p>
                </div>
              ))
            ) : (
              <p className="text-xs text-[#858197]">No upcoming permissions scheduled.</p>
            )}
          </div>
          <div className="lg:col-span-8 space-y-3">
            <h2 className="text-base font-bold">Recent Uploaded Letters</h2>
            {renderLettersTable(deptLetters.slice(0, 5))}
          </div>
        </div>
      </div>
    )
  }

  // 2. UPLOAD PERMISSION
  if (page === 'Upload Permission') {
    return (
      <UploadPermissionWizard
        profile={profile}
        state={state}
        isDemo={isDemo}
        onPublish={onPublish}
        onToast={onToast}
        onCopyRolls={onCopyRolls}
      />
    )
  }

  // 3. DOCUMENT VERIFICATION
  if (page === 'Document Verification') {
    return (
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-extrabold">Document Verification Queue</h1>
            <p className="text-sm text-[#858197] mt-1">
              Review extracted fields, verify roll number membership, or launch a new permission verification.
            </p>
          </div>
          <button type="button" onClick={() => onNavigate('Upload Permission')} className="btn-primary">
            <FileCheck2 size={16} /> Start New Verification
          </button>
        </div>
        <div className="card-surface p-6 space-y-3">
          <h2 className="text-base font-bold">Verification Policy Checklist</h2>
          <div className="grid sm:grid-cols-2 gap-3 text-xs">
            {[
              'All listed roll numbers must belong to your authorized department (' + profile.department + ').',
              'Even Dean or Principal approvals require HOD verification before faculty distribution.',
              'SHA-256 document hashing automatically prevents duplicate letter publication.',
              'Every student must resolve to at least one scheduled CYF class period in the approved window.',
            ].map((item, i) => (
              <div key={i} className="flex items-start gap-2.5 p-3.5 rounded-2xl bg-[#f7f5fc] dark:bg-[#241e3d]">
                <CheckCircle2 size={16} className="text-[#2dc49a] shrink-0 mt-0.5" />
                <span>{item}</span>
              </div>
            ))}
          </div>
        </div>
        {renderLettersTable(deptLetters)}
      </div>
    )
  }

  // 4. FACULTY MAPPING
  if (page === 'Faculty Mapping') {
    const visible = deptAssignments.filter((a) => {
      const dateOk =
        dateFilter === 'all' ||
        (dateFilter === 'today' && a.date === today) ||
        (dateFilter === 'upcoming' && a.date > today) ||
        (dateFilter === 'date' && a.date === selectedDate)
      const searchOk =
        !effectiveSearch ||
        [a.roll, a.course, a.faculty_name, a.faculty_id, a.period]
          .join(' ')
          .toLowerCase()
          .includes(effectiveSearch)
      return dateOk && searchOk
    })

    return (
      <div className="space-y-5">
        <div>
          <h1 className="text-2xl font-extrabold">Faculty Mapping</h1>
          <p className="text-sm text-[#858197] mt-1">
            Individual CYF student-to-faculty period mappings for {profile.department}.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2 bg-white dark:bg-[#1c1830] border border-[#e6e1f2] dark:border-[#322b52] rounded-full px-4 py-2 flex-1 min-w-[220px]">
            <Search size={16} className="text-[#8e78c9]" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search roll number, faculty, or subject…"
              className="bg-transparent text-xs w-full focus:outline-none"
            />
          </div>
          <select
            value={dateFilter}
            onChange={(e) => setDateFilter(e.target.value as any)}
            className="input-field !w-auto !rounded-full !py-2 !text-xs"
          >
            <option value="today">Today</option>
            <option value="upcoming">Upcoming</option>
            <option value="all">All Dates</option>
            <option value="date">Specific Date</option>
          </select>
          {dateFilter === 'date' && (
            <input
              type="date"
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
              className="input-field !w-auto !rounded-full !py-2 !text-xs"
            />
          )}
        </div>
        <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-4">
          {groupPeriods(visible).length ? (
            groupPeriods(visible).map((g, i) => (
              <PeriodCard key={i} group={g} role="hod" onCopyRolls={onCopyRolls} />
            ))
          ) : (
            <div className="card-surface p-10 text-center text-xs text-[#858197] col-span-full">
              No matching faculty-period assignments for this filter.
            </div>
          )}
        </div>
      </div>
    )
  }

  // 5. ACTIVE PERMISSIONS
  if (page === 'Active Permissions') {
    return (
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-extrabold">Active Permissions</h1>
            <p className="text-sm text-[#858197] mt-1">
              Currently active and upcoming published permissions for {profile.department}.
            </p>
          </div>
          <button type="button" onClick={() => onNavigate('Upload Permission')} className="btn-primary">
            <FileUp size={16} /> Upload permission
          </button>
        </div>
        {renderLettersTable(activeLetters)}
      </div>
    )
  }

  // 6. PERMISSION HISTORY
  if (page === 'Permission History') {
    return (
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-extrabold">Permission History</h1>
            <p className="text-sm text-[#858197] mt-1">
              Complete published, expired, and revoked permission ledger for {profile.department}.
            </p>
          </div>
          <button
            type="button"
            onClick={() =>
              exportWorkbook(
                {
                  PermissionLetters: deptLetters.map((l) => ({
                    Reference: l.reference_no,
                    Authority: l.authority,
                    Reason: l.reason,
                    Start: l.start_date,
                    End: l.end_date,
                    Time: `${l.start_time}-${l.end_time}`,
                    Students: l.rolls.join(', '),
                    Status: getEffectiveLetterStatus(l, today),
                  })),
                  StudentPeriodMappings: deptAssignments,
                },
                `AttendSync-${profile.department}-Permissions.xlsx`
              )
            }
            className="btn-secondary"
          >
            <Download size={15} /> Export Excel
          </button>
        </div>
        <div className="flex items-center gap-2 bg-white dark:bg-[#1c1830] border border-[#e6e1f2] dark:border-[#322b52] rounded-full px-4 py-2 max-w-md">
          <Search size={16} className="text-[#8e78c9]" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search reference, reason, authority, or roll…"
            className="bg-transparent text-xs w-full focus:outline-none"
          />
        </div>
        {renderLettersTable(deptLetters)}
      </div>
    )
  }

  // 7. REPORTS
  if (page === 'Reports') {
    const byFaculty = Object.values(
      deptAssignments.reduce<Record<string, { faculty_id: string; faculty_name: string; periods: number; students: Set<string> }>>(
        (acc, a) => {
          if (!acc[a.faculty_id]) {
            acc[a.faculty_id] = { faculty_id: a.faculty_id, faculty_name: a.faculty_name, periods: 0, students: new Set() }
          }
          acc[a.faculty_id].periods++
          acc[a.faculty_id].students.add(a.roll)
          return acc
        },
        {}
      )
    )

    const byDate = Object.values(
      deptAssignments.reduce<Record<string, { date: string; records: number; published: number; revoked: number }>>(
        (acc, a) => {
          if (!acc[a.date]) acc[a.date] = { date: a.date, records: 0, published: 0, revoked: 0 }
          acc[a.date].records++
          if (a.status === 'published') acc[a.date].published++
          else acc[a.date].revoked++
          return acc
        },
        {}
      )
    ).sort((a, b) => b.date.localeCompare(a.date))

    return (
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-extrabold">Department Reports</h1>
            <p className="text-sm text-[#858197] mt-1">
              Exportable Faculty-wise, Student-period, and Date-wise reports for {profile.department}.
            </p>
          </div>
          <button
            type="button"
            onClick={() =>
              exportWorkbook(
                {
                  FacultySummary: byFaculty.map((f) => ({
                    FacultyID: f.faculty_id,
                    FacultyName: f.faculty_name,
                    UniqueStudents: f.students.size,
                    PeriodRecords: f.periods,
                  })),
                  DateSummary: byDate,
                  StudentPeriods: deptAssignments,
                },
                `AttendSync-${profile.department}-Report.xlsx`
              )
            }
            className="btn-primary"
          >
            <Download size={15} /> Export Full Report (.xlsx)
          </button>
        </div>

        <div className="flex gap-2">
          {([
            ['faculty', 'Faculty-wise'],
            ['student', 'Student-period'],
            ['date', 'Date-wise'],
          ] as const).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setReportTab(id)}
              className={reportTab === id ? 'btn-primary !py-2 !text-xs' : 'btn-secondary !py-2 !text-xs'}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="card-surface overflow-x-auto">
          {reportTab === 'faculty' && (
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="bg-[#faf9fc] dark:bg-[#231e3b] text-[11px] uppercase text-[#7c7491]">
                  <th className="py-3 px-5">Faculty ID</th>
                  <th className="py-3 px-4">Faculty Name</th>
                  <th className="py-3 px-4">Unique Students</th>
                  <th className="py-3 px-4">Total Period Records</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#f1edf6] dark:divide-[#2a2444]">
                {byFaculty.map((f) => (
                  <tr key={f.faculty_id}>
                    <td className="py-3.5 px-5 font-mono font-semibold">{f.faculty_id}</td>
                    <td className="py-3.5 px-4 font-semibold">{f.faculty_name}</td>
                    <td className="py-3.5 px-4">{f.students.size}</td>
                    <td className="py-3.5 px-4 font-bold text-[#7849eb]">{f.periods}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {reportTab === 'student' && (
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="bg-[#faf9fc] dark:bg-[#231e3b] text-[11px] uppercase text-[#7c7491]">
                  <th className="py-3 px-5">Roll</th>
                  <th className="py-3 px-4">Date</th>
                  <th className="py-3 px-4">Period & Course</th>
                  <th className="py-3 px-4">Faculty</th>
                  <th className="py-3 px-4">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#f1edf6] dark:divide-[#2a2444]">
                {deptAssignments.slice(0, 100).map((a) => (
                  <tr key={a.id}>
                    <td className="py-3 px-5 font-mono font-semibold">{a.roll}</td>
                    <td className="py-3 px-4">{fmtDate(a.date)}</td>
                    <td className="py-3 px-4">
                      {a.period} · {a.course}
                    </td>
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

          {reportTab === 'date' && (
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="bg-[#faf9fc] dark:bg-[#231e3b] text-[11px] uppercase text-[#7c7491]">
                  <th className="py-3 px-5">Date</th>
                  <th className="py-3 px-4">Total Records</th>
                  <th className="py-3 px-4">Published</th>
                  <th className="py-3 px-4">Revoked</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#f1edf6] dark:divide-[#2a2444]">
                {byDate.map((d) => (
                  <tr key={d.date}>
                    <td className="py-3.5 px-5 font-semibold">{fmtDate(d.date)}</td>
                    <td className="py-3.5 px-4">{d.records}</td>
                    <td className="py-3.5 px-4 text-[#178a6b] font-semibold">{d.published}</td>
                    <td className="py-3.5 px-4 text-[#b43658] font-semibold">{d.revoked}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    )
  }

  // 8. AUDIT LOGS
  const deptAudit = state.audit.filter(
    (a) => !a.department || a.department === profile.department || a.department === 'ALL'
  )

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-extrabold">Department Audit Logs</h1>
        <p className="text-sm text-[#858197] mt-1">
          Immutable log of permission publications, revocations, and verifications in {profile.department}.
        </p>
      </div>
      <div className="card-surface overflow-x-auto">
        <table className="w-full text-left text-sm min-w-[600px]">
          <thead>
            <tr className="bg-[#faf9fc] dark:bg-[#231e3b] text-[11px] uppercase text-[#7c7491]">
              <th className="py-3.5 px-5">Action</th>
              <th className="py-3.5 px-4">Actor</th>
              <th className="py-3.5 px-4">Details</th>
              <th className="py-3.5 px-5">Timestamp</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#f1edf6] dark:divide-[#2a2444]">
            {deptAudit.map((a) => (
              <tr key={a.id}>
                <td className="py-3.5 px-5">
                  <span
                    className={`pill-badge ${
                      a.action === 'Revoked'
                        ? 'bg-[#fcebf1] text-[#b43658]'
                        : 'bg-[#e7f9f3] text-[#178a6b]'
                    }`}
                  >
                    {a.action}
                  </span>
                </td>
                <td className="py-3.5 px-4 font-semibold">{a.actor}</td>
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
