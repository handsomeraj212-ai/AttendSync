import React, { useMemo, useState } from 'react'
import {
  ArrowRight,
  Bell,
  CalendarDays,
  CheckCheck,
  Clock,
  Info,
  Search,
  Users,
} from 'lucide-react'
import type { AppState, Profile } from '../../types/index.ts'
import { addDays, day, groupPeriods } from '../../lib/cyfEngine.ts'
import { KpiCard } from '../../components/KpiCard.tsx'
import { ActivityBarChart, StatusDonutChart } from '../../components/AnalyticsCharts.tsx'
import { PeriodCard } from '../../components/PeriodCard.tsx'

interface FacultyPagesProps {
  page: string
  profile: Profile
  state: AppState
  globalSearch: string
  onNavigate: (page: string) => void
  onCopyRolls: (rolls: string[]) => void
  onCopySingleRoll: (roll: string) => void
  onAcknowledgePeriods: (periodIds: string[]) => void
  onMarkNotificationRead: (id: string) => void
  onMarkAllNotificationsRead: () => void
  onUpdateNotificationPrefs: (prefs: { notifyOnPublish?: boolean; notifyOnRevoke?: boolean }) => void
}

const fmtDate = (d: string) =>
  d
    ? new Date(d.slice(0, 10) + 'T00:00:00').toLocaleDateString('en-IN', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      })
    : '—'

export const FacultyPages: React.FC<FacultyPagesProps> = ({
  page,
  profile,
  state,
  globalSearch,
  onNavigate,
  onCopyRolls,
  onCopySingleRoll,
  onAcknowledgePeriods,
  onMarkNotificationRead,
  onMarkAllNotificationsRead,
  onUpdateNotificationPrefs,
}) => {
  const [query, setQuery] = useState('')
  const [dateFilter, setDateFilter] = useState<'all' | 'today' | 'upcoming' | 'date'>('all')
  const [selectedDate, setSelectedDate] = useState(day())
  const [periodFilter, setPeriodFilter] = useState('ALL')
  const [statusFilter, setStatusFilter] = useState<'all' | 'published' | 'revoked'>('all')

  const today = day()
  const effectiveSearch = (query || globalSearch).trim().toLowerCase()

  // Strict faculty data isolation: ONLY assignments mapped to this faculty member's faculty_id
  const myRows = useMemo(
    () =>
      state.assignments
        .filter((a) => a.faculty_id === profile.faculty_id)
        // Minimize confidential letter information for faculty view
        .map((a) => ({ ...a, reason: 'Approved permission' })),
    [state.assignments, profile.faculty_id]
  )

  const todayPublished = useMemo(
    () => myRows.filter((a) => a.date === today && a.status === 'published'),
    [myRows, today]
  )

  const upcomingPublished = useMemo(
    () => myRows.filter((a) => a.date > today && a.status === 'published'),
    [myRows, today]
  )

  const myNotifications = useMemo(
    () => state.notifications.filter((n) => n.faculty_id === profile.faculty_id),
    [state.notifications, profile.faculty_id]
  )

  const unreadCount = myNotifications.filter((n) => !n.is_read).length

  const sevenDayData = useMemo(() => {
    return Array.from({ length: 7 }, (_, i) => {
      const dateStr = addDays(today, i - 6)
      const dt = new Date(dateStr + 'T12:00:00Z')
      return {
        date: dateStr,
        label: dt.toLocaleDateString('en-IN', { weekday: 'short', timeZone: 'UTC' }),
        count: myRows.filter((a) => a.date === dateStr && a.status === 'published').length,
        isHighlight: i === 6,
      }
    })
  }, [myRows, today])

  const publishedCount = myRows.filter((a) => a.status === 'published').length
  const revokedCount = myRows.filter((a) => a.status === 'revoked').length

  const renderNoticeBanner = () => (
    <div className="rounded-2xl bg-[#f2edfc] dark:bg-[#241e3d] px-4 py-3 text-xs text-[#4f3699] dark:text-[#cbb9ff] flex items-center gap-2.5">
      <Info size={16} className="shrink-0 text-[#7849eb]" />
      <span>
        Showing only students individually mapped to <strong>{profile.name} ({profile.faculty_id})</strong> under CYF. Copy roll numbers here and mark official attendance in the Aditya University ERP portal.
      </span>
    </div>
  )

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
        <div>
          <p className="inline-flex items-center gap-1.5 text-xs font-bold text-[#7849eb] mb-1.5">
            <CalendarDays size={14} /> {fmtDate(today)} · Faculty ID {profile.faculty_id}
          </p>
          <h1 className="text-2xl md:text-3xl font-extrabold tracking-tight">
            {greeting}, {profile.name.split(' ').slice(-1)[0]}.
          </h1>
          <p className="text-sm text-[#858197] mt-1">
            Your attendance permissions · Approved students across your selected CYF courses.
          </p>
        </div>

        {renderNoticeBanner()}

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
          <KpiCard
            label="Today's eligible students"
            value={new Set(todayPublished.map((a) => a.roll)).size}
            icon={Users}
            accent="purple"
            onClick={() => onNavigate("Today's Permissions")}
          />
          <KpiCard
            label="Affected classes today"
            value={groupPeriods(todayPublished).length}
            icon={CalendarDays}
            accent="mint"
            onClick={() => onNavigate("Today's Permissions")}
          />
          <KpiCard
            label="Upcoming records"
            value={upcomingPublished.length}
            icon={Clock}
            accent="violet"
            onClick={() => onNavigate('Upcoming Permissions')}
          />
          <KpiCard
            label="Unread notifications"
            value={unreadCount}
            icon={Bell}
            accent="teal"
            onClick={() => onNavigate('Notifications')}
          />
        </div>

        <div className="grid lg:grid-cols-12 gap-4">
          <div className="lg:col-span-8">
            <ActivityBarChart
              title="7-Day Approved Student-Period Activity"
              subtitle="Only classes assigned to you under CYF"
              rangeLabel={`${fmtDate(sevenDayData[0].date)} — ${fmtDate(sevenDayData[6].date)}`}
              data={sevenDayData}
              onBarClick={(item) => {
                if (item.date) {
                  setSelectedDate(item.date)
                  setDateFilter('date')
                  onNavigate('Period-wise View')
                }
              }}
            />
          </div>
          <div className="lg:col-span-4">
            <StatusDonutChart
              title="Record Status"
              subtitle="Your assigned permissions"
              published={publishedCount}
              revoked={revokedCount}
            />
          </div>
        </div>

        <div>
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-lg font-bold">Today’s Classes</h2>
            <button
              type="button"
              onClick={() => onNavigate('Period-wise View')}
              className="text-xs font-bold text-[#7849eb] inline-flex items-center gap-1 hover:underline"
            >
              View all periods <ArrowRight size={14} />
            </button>
          </div>
          <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-4">
            {groupPeriods(todayPublished).length ? (
              groupPeriods(todayPublished).map((g, i) => (
                <PeriodCard
                  key={i}
                  group={g}
                  role="faculty"
                  onCopyRolls={onCopyRolls}
                  onCopySingleRoll={onCopySingleRoll}
                  onAcknowledge={onAcknowledgePeriods}
                />
              ))
            ) : (
              <div className="card-surface p-8 text-center text-xs text-[#858197] col-span-full">
                No eligible student permissions scheduled for your classes today.
              </div>
            )}
          </div>
        </div>
      </div>
    )
  }

  // 2. TODAY'S PERMISSIONS
  if (page === "Today's Permissions") {
    const filtered = myRows.filter(
      (a) =>
        a.date === today &&
        (!effectiveSearch ||
          [a.roll, a.course, a.period].join(' ').toLowerCase().includes(effectiveSearch))
    )
    return (
      <div className="space-y-5">
        <div>
          <h1 className="text-2xl font-extrabold">Today’s Permissions</h1>
          <p className="text-sm text-[#858197] mt-1">
            Eligible roll numbers for your classes on {fmtDate(today)}. Click any roll number to copy individually.
          </p>
        </div>
        {renderNoticeBanner()}
        <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-4">
          {groupPeriods(filtered).length ? (
            groupPeriods(filtered).map((g, i) => (
              <PeriodCard
                key={i}
                group={g}
                role="faculty"
                onCopyRolls={onCopyRolls}
                onCopySingleRoll={onCopySingleRoll}
                onAcknowledge={onAcknowledgePeriods}
              />
            ))
          ) : (
            <div className="card-surface p-10 text-center text-xs text-[#858197] col-span-full">
              No permissions for your classes today.
            </div>
          )}
        </div>
      </div>
    )
  }

  // 3. UPCOMING PERMISSIONS
  if (page === 'Upcoming Permissions') {
    const groupedByDate = Object.entries(
      upcomingPublished.reduce<Record<string, typeof upcomingPublished>>((acc, row) => {
        if (!acc[row.date]) acc[row.date] = []
        acc[row.date].push(row)
        return acc
      }, {})
    ).sort(([a], [b]) => a.localeCompare(b))

    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-extrabold">Upcoming Permissions Timeline</h1>
          <p className="text-sm text-[#858197] mt-1">
            Advance view of HOD-verified permissions affecting your future classes.
          </p>
        </div>
        {groupedByDate.length ? (
          groupedByDate.map(([dateStr, items]) => (
            <div key={dateStr} className="space-y-3">
              <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#f2edfc] dark:bg-[#272046] text-xs font-bold text-[#633ec4] dark:text-[#d0bfff]">
                <CalendarDays size={14} /> {fmtDate(dateStr)} · {new Set(items.map((x) => x.roll)).size} students
              </div>
              <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-4">
                {groupPeriods(items).map((g, idx) => (
                  <PeriodCard
                    key={idx}
                    group={g}
                    role="faculty"
                    onCopyRolls={onCopyRolls}
                    onCopySingleRoll={onCopySingleRoll}
                    onAcknowledge={onAcknowledgePeriods}
                  />
                ))}
              </div>
            </div>
          ))
        ) : (
          <div className="card-surface p-10 text-center text-xs text-[#858197]">
            No upcoming permissions scheduled for your classes.
          </div>
        )}
      </div>
    )
  }

  // 4. PERIOD-WISE VIEW & 5. PERMISSION HISTORY
  if (page === 'Period-wise View' || page === 'Permission History') {
    const periodsList = [...new Set(myRows.map((r) => r.period))].sort()
    const visible = myRows.filter((a) => {
      const dOk =
        page === 'Permission History'
          ? true
          : dateFilter === 'all' ||
            (dateFilter === 'today' && a.date === today) ||
            (dateFilter === 'upcoming' && a.date > today) ||
            (dateFilter === 'date' && a.date === selectedDate)
      const pOk = periodFilter === 'ALL' || a.period === periodFilter
      const sOk = statusFilter === 'all' || a.status === statusFilter
      const qOk =
        !effectiveSearch ||
        [a.roll, a.course, a.period, a.date].join(' ').toLowerCase().includes(effectiveSearch)
      return dOk && pOk && sOk && qOk
    })

    return (
      <div className="space-y-5">
        <div>
          <h1 className="text-2xl font-extrabold">{page}</h1>
          <p className="text-sm text-[#858197] mt-1">
            Search by roll number or subject, filter by date, period, and published/revoked status.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center gap-2 bg-white dark:bg-[#1c1830] border border-[#e6e1f2] dark:border-[#322b52] rounded-full px-4 py-2 flex-1 min-w-[210px]">
            <Search size={15} className="text-[#8e78c9]" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search roll number or subject…"
              className="bg-transparent text-xs w-full focus:outline-none"
            />
          </div>

          {page === 'Period-wise View' && (
            <>
              <select
                value={dateFilter}
                onChange={(e) => setDateFilter(e.target.value as any)}
                className="input-field !w-auto !rounded-full !py-2 !text-xs"
              >
                <option value="all">All Dates</option>
                <option value="today">Today</option>
                <option value="upcoming">Upcoming</option>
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
            </>
          )}

          <select
            value={periodFilter}
            onChange={(e) => setPeriodFilter(e.target.value)}
            className="input-field !w-auto !rounded-full !py-2 !text-xs"
          >
            <option value="ALL">All Periods</option>
            {periodsList.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as any)}
            className="input-field !w-auto !rounded-full !py-2 !text-xs"
          >
            <option value="all">Published & Revoked</option>
            <option value="published">Published Only</option>
            <option value="revoked">Revoked Only</option>
          </select>
        </div>

        <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-4">
          {groupPeriods(visible).length ? (
            groupPeriods(visible).map((g, i) => (
              <PeriodCard
                key={i}
                group={g}
                role="faculty"
                onCopyRolls={onCopyRolls}
                onCopySingleRoll={onCopySingleRoll}
                onAcknowledge={onAcknowledgePeriods}
              />
            ))
          ) : (
            <div className="card-surface p-10 text-center text-xs text-[#858197] col-span-full">
              No matching records found.
            </div>
          )}
        </div>
      </div>
    )
  }

  // 6. NOTIFICATIONS
  return (
    <div className="space-y-6 max-w-4xl">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold">Notifications</h1>
          <p className="text-sm text-[#858197] mt-1">
            Real-time permission alerts scoped exclusively to your assigned courses.
          </p>
        </div>
        {unreadCount > 0 && (
          <button type="button" onClick={onMarkAllNotificationsRead} className="btn-secondary">
            <CheckCheck size={15} /> Mark all read ({unreadCount})
          </button>
        )}
      </div>

      <div className="card-surface p-5 flex flex-wrap items-center justify-between gap-4 text-xs">
        <strong className="font-bold">In-App Notification Preferences</strong>
        <div className="flex flex-wrap items-center gap-5">
          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              className="accent-[#7849eb]"
              checked={state.settings.notifyOnPublish}
              onChange={(e) => onUpdateNotificationPrefs({ notifyOnPublish: e.target.checked })}
            />
            New published permissions
          </label>
          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              className="accent-[#7849eb]"
              checked={state.settings.notifyOnRevoke}
              onChange={(e) => onUpdateNotificationPrefs({ notifyOnRevoke: e.target.checked })}
            />
            Permission revocations
          </label>
        </div>
      </div>

      <div className="space-y-3">
        {myNotifications.length ? (
          myNotifications.map((n) => (
            <div
              key={n.id}
              className={`card-surface p-5 flex items-start justify-between gap-4 ${
                !n.is_read ? 'border-[#cbbaf7] bg-[#fbf9ff] dark:bg-[#231c3d]' : ''
              }`}
            >
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  {!n.is_read && <span className="w-2 h-2 rounded-full bg-[#7849eb]" />}
                  <strong className="text-sm font-bold">{n.title}</strong>
                  <span
                    className={`pill-badge !text-[10px] ${
                      n.type === 'permission_revoked'
                        ? 'bg-[#fcebf1] text-[#b43658]'
                        : 'bg-[#e7f9f3] text-[#178a6b]'
                    }`}
                  >
                    {n.type.replace('_', ' ')}
                  </span>
                </div>
                <p className="text-xs text-[#645d7a] dark:text-[#b7b0d1]">{n.message}</p>
                <p className="text-[11px] text-[#9891ab]">
                  {new Date(n.created_at).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })}
                </p>
              </div>
              {!n.is_read && (
                <button
                  type="button"
                  onClick={() => onMarkNotificationRead(n.id)}
                  className="btn-secondary !py-1.5 !px-3 !text-xs shrink-0"
                >
                  Mark read
                </button>
              )}
            </div>
          ))
        ) : (
          <div className="card-surface p-10 text-center text-xs text-[#858197]">
            You have no notifications yet.
          </div>
        )}
      </div>
    </div>
  )
}
