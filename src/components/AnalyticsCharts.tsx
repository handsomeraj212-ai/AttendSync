import React from 'react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { ShieldCheck } from 'lucide-react'

export interface BarDatum {
  label: string
  date?: string
  count: number
  isHighlight?: boolean
}

interface ActivityBarChartProps {
  title: string
  subtitle: string
  rangeLabel?: string
  data: BarDatum[]
  onBarClick?: (item: BarDatum) => void
}

export const ActivityBarChart: React.FC<ActivityBarChartProps> = ({
  title,
  subtitle,
  rangeLabel,
  data,
  onBarClick,
}) => {
  return (
    <section className="card-surface p-6">
      <div className="flex items-start justify-between gap-3 mb-5">
        <div>
          <h2 className="text-base font-bold text-[#211c39] dark:text-white">{title}</h2>
          <p className="text-xs text-[#858197] dark:text-[#9c96b5] mt-0.5">{subtitle}</p>
        </div>
        {rangeLabel && (
          <span className="text-[11px] font-medium px-3 py-1.5 rounded-full bg-[#f5f3fa] dark:bg-[#272142] text-[#6d6485] dark:text-[#bdb6d6] whitespace-nowrap">
            {rangeLabel}
          </span>
        )}
      </div>

      <div className="h-52 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 8, right: 6, left: -22, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#ece8f6" opacity={0.6} />
            <XAxis
              dataKey="label"
              axisLine={false}
              tickLine={false}
              tick={{ fill: '#858197', fontSize: 12, fontWeight: 600 }}
            />
            <YAxis
              allowDecimals={false}
              axisLine={false}
              tickLine={false}
              tick={{ fill: '#9a94ad', fontSize: 11 }}
            />
            <Tooltip
              cursor={{ fill: 'rgba(120, 73, 235, 0.06)', radius: 12 }}
              contentStyle={{
                borderRadius: 14,
                border: '1px solid #e6dff5',
                boxShadow: '0 8px 24px rgba(50,32,80,0.08)',
                fontSize: 12,
              }}
            />
            <Bar
              dataKey="count"
              name="Records"
              radius={[12, 12, 6, 6]}
              maxBarSize={38}
              onClick={(entry) => {
                if (onBarClick && entry?.payload) onBarClick(entry.payload as BarDatum)
              }}
              className={onBarClick ? 'cursor-pointer' : ''}
            >
              {data.map((entry, idx) => (
                <Cell
                  key={idx}
                  fill={entry.isHighlight ? '#322050' : '#7849EB'}
                  fillOpacity={entry.isHighlight ? 1 : 0.88}
                />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
    </section>
  )
}

interface StatusDonutChartProps {
  title: string
  subtitle: string
  published: number
  revoked: number
  expired?: number
}

export const StatusDonutChart: React.FC<StatusDonutChartProps> = ({
  title,
  subtitle,
  published,
  revoked,
  expired = 0,
}) => {
  const total = published + revoked + expired
  const chartData =
    total > 0
      ? [
          { name: 'Published', value: published, color: '#7849EB' },
          { name: 'Revoked', value: revoked, color: '#E85D88' },
          ...(expired > 0 ? [{ name: 'Expired', value: expired, color: '#2DC49A' }] : []),
        ].filter((x) => x.value > 0)
      : [{ name: 'No Records', value: 1, color: '#E9E5F5' }]

  return (
    <section className="card-surface p-6 flex flex-col justify-between">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h2 className="text-base font-bold text-[#211c39] dark:text-white">{title}</h2>
          <p className="text-xs text-[#858197] dark:text-[#9c96b5] mt-0.5">{subtitle}</p>
        </div>
        <div className="w-8 h-8 rounded-full bg-[#f2edfc] dark:bg-[#2a224a] text-[#7849eb] flex items-center justify-center">
          <ShieldCheck size={17} />
        </div>
      </div>

      <div className="relative h-44 w-full flex items-center justify-center my-2">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={chartData}
              dataKey="value"
              innerRadius={52}
              outerRadius={72}
              paddingAngle={total > 0 ? 3 : 0}
              stroke="none"
            >
              {chartData.map((entry, idx) => (
                <Cell key={idx} fill={entry.color} />
              ))}
            </Pie>
            {total > 0 && (
              <Tooltip
                contentStyle={{
                  borderRadius: 12,
                  border: '1px solid #e6dff5',
                  fontSize: 12,
                }}
              />
            )}
          </PieChart>
        </ResponsiveContainer>
        <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
          <span className="text-2xl font-bold text-[#211c39] dark:text-white leading-none">
            {total}
          </span>
          <span className="text-[11px] text-[#858197] mt-1">Records</span>
        </div>
      </div>

      <div className="space-y-2 text-xs">
        <div className="flex items-center justify-between">
          <span className="flex items-center gap-2 text-[#69617e] dark:text-[#b7b0d1]">
            <span className="w-2.5 h-2.5 rounded-full bg-[#7849EB]" /> Published
          </span>
          <strong className="text-[#211c39] dark:text-white">{published}</strong>
        </div>
        <div className="flex items-center justify-between">
          <span className="flex items-center gap-2 text-[#69617e] dark:text-[#b7b0d1]">
            <span className="w-2.5 h-2.5 rounded-full bg-[#E85D88]" /> Revoked
          </span>
          <strong className="text-[#211c39] dark:text-white">{revoked}</strong>
        </div>
        {expired > 0 && (
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-2 text-[#69617e] dark:text-[#b7b0d1]">
              <span className="w-2.5 h-2.5 rounded-full bg-[#2DC49A]" /> Expired
            </span>
            <strong className="text-[#211c39] dark:text-white">{expired}</strong>
          </div>
        )}
      </div>
    </section>
  )
}
