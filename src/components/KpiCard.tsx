import React from 'react'
import type { LucideIcon } from 'lucide-react'

interface KpiCardProps {
  label: string
  value: number | string
  subtitle?: string
  icon: LucideIcon
  accent?: 'purple' | 'mint' | 'violet' | 'teal' | 'indigo' | 'emerald'
  onClick?: () => void
}

const ACCENT_MAP: Record<NonNullable<KpiCardProps['accent']>, string> = {
  purple: 'from-[#8a55f6] to-[#673bd2]',
  mint: 'from-[#42d1aa] to-[#1ba384]',
  violet: 'from-[#9e7df2] to-[#724bd8]',
  teal: 'from-[#4ec7c0] to-[#239690]',
  indigo: 'from-[#5a4399] to-[#322050]',
  emerald: 'from-[#2dc49a] to-[#178a6b]',
}

export const KpiCard: React.FC<KpiCardProps> = ({
  label,
  value,
  subtitle,
  icon: Icon,
  accent = 'purple',
  onClick,
}) => {
  const Wrapper = onClick ? 'button' : 'div'
  return (
    <Wrapper
      type={onClick ? 'button' : undefined}
      onClick={onClick}
      className={`card-surface p-5 flex flex-col justify-between gap-4 text-left w-full ${
        onClick ? 'hover:border-[#cbbaf7] hover:-translate-y-0.5 cursor-pointer' : ''
      }`}
    >
      <div className="flex items-center gap-3">
        <div
          className={`w-11 h-11 rounded-full bg-gradient-to-br ${ACCENT_MAP[accent]} text-white flex items-center justify-center shrink-0 shadow-sm`}
        >
          <Icon size={20} />
        </div>
        <div className="min-w-0">
          <p className="text-xs font-semibold text-[#6e6785] dark:text-[#ada6c9] leading-snug">
            {label}
          </p>
          {subtitle && (
            <p className="text-[11px] text-[#9891ab] dark:text-[#7c7599] truncate mt-0.5">
              {subtitle}
            </p>
          )}
        </div>
      </div>
      <div className="text-3xl font-bold tracking-tight text-[#211c39] dark:text-white leading-none">
        {value}
      </div>
    </Wrapper>
  )
}
