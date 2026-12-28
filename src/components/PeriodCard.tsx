import React from 'react'
import { CalendarDays, Check, CheckCircle2, Copy, ShieldCheck } from 'lucide-react'
import type { Assignment, Role } from '../types/index.ts'

interface PeriodCardProps {
  group: Assignment[]
  role: Role
  onCopyRolls: (rolls: string[]) => void
  onCopySingleRoll?: (roll: string) => void
  onAcknowledge?: (periodIds: string[]) => void
}

const fmtDate = (d: string) =>
  d
    ? new Date(d.slice(0, 10) + 'T00:00:00').toLocaleDateString('en-IN', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      })
    : '—'

export const PeriodCard: React.FC<PeriodCardProps> = ({
  group,
  role,
  onCopyRolls,
  onCopySingleRoll,
  onAcknowledge,
}) => {
  const first = group[0]
  const publishedRows = group.filter((a) => a.status === 'published')
  const revokedRows = group.filter((a) => a.status === 'revoked')
  const uniquePublishedRolls = [...new Set(publishedRows.map((a) => a.roll))]
  const allAcknowledged =
    publishedRows.length > 0 && publishedRows.every((a) => Boolean(a.acknowledged_at))

  return (
    <article className="card-surface p-5 flex flex-col justify-between gap-4 hover:border-[#d3c4f8]">
      <div>
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-full bg-[#f2edfc] dark:bg-[#2a224a] text-[#7849eb] flex items-center justify-center shrink-0">
            <CalendarDays size={18} />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-[#211c39] dark:text-white truncate">
                {first.course}
              </h3>
              <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-[#f3f0fa] dark:bg-[#2a2347] text-[#6d59a3] dark:text-[#c7b3ff] shrink-0">
                {new Set(group.map((a) => a.roll)).size} students
              </span>
            </div>
            <p className="text-xs text-[#858197] dark:text-[#9f99b8] mt-1">
              {first.period} · {first.start_time.slice(0, 5)}–{first.end_time.slice(0, 5)} ·{' '}
              {fmtDate(first.date)}
            </p>
            {role !== 'faculty' && (
              <p className="text-xs font-medium text-[#5e479c] dark:text-[#bca6f8] mt-0.5">
                {first.faculty_name} ({first.faculty_id})
              </p>
            )}
          </div>
        </div>

        <div className="flex flex-wrap gap-2 mt-4">
          {uniquePublishedRolls.map((roll) => (
            <button
              key={roll}
              type="button"
              title="Click to copy roll number"
              onClick={() => (onCopySingleRoll ? onCopySingleRoll(roll) : onCopyRolls([roll]))}
              className="font-mono text-xs font-semibold px-2.5 py-1.5 rounded-lg border border-[#e6def7] dark:border-[#3b3261] bg-[#faf8ff] dark:bg-[#241e3d] text-[#5c3eb1] dark:text-[#d5c5ff] hover:bg-[#f0e9ff] transition-colors inline-flex items-center gap-1"
            >
              {roll}
            </button>
          ))}
          {revokedRows.map((a) => (
            <span
              key={a.id}
              className="font-mono text-xs px-2.5 py-1.5 rounded-lg border border-[#f7d9e0] dark:border-[#5e273d] bg-[#fff0f4] dark:bg-[#3a1a27] text-[#b14562] dark:text-[#ff9bb5]"
            >
              {a.roll} · revoked
            </span>
          ))}
        </div>
      </div>

      <div className="flex items-center justify-between gap-2 pt-3 border-t border-[#f0edf5] dark:border-[#2a2444]">
        <span
          className={`inline-flex items-center gap-1.5 text-xs font-semibold ${
            publishedRows.length
              ? 'text-[#1b997a] dark:text-[#5fe3be]'
              : 'text-[#b44a65] dark:text-[#ff9bb5]'
          }`}
        >
          <ShieldCheck size={15} />
          {publishedRows.length ? 'HOD Verified' : 'Revoked'}
        </span>

        <div className="flex items-center gap-2">
          {role === 'faculty' && onAcknowledge && publishedRows.length > 0 && (
            <button
              type="button"
              onClick={() => onAcknowledge(publishedRows.map((p) => p.id))}
              disabled={allAcknowledged}
              className={allAcknowledged ? 'btn-mint !py-1.5 !px-3 !text-xs' : 'btn-secondary !py-1.5 !px-3 !text-xs'}
            >
              {allAcknowledged ? <CheckCircle2 size={14} /> : <Check size={14} />}
              {allAcknowledged ? 'Seen' : 'Acknowledge'}
            </button>
          )}
          <button
            type="button"
            disabled={!uniquePublishedRolls.length}
            onClick={() => onCopyRolls(uniquePublishedRolls)}
            className="btn-secondary !py-1.5 !px-3 !text-xs"
          >
            <Copy size={14} /> Copy rolls
          </button>
        </div>
      </div>
    </article>
  )
}
