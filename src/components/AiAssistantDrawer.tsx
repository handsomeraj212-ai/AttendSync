import React, { useState } from 'react'
import { Bot, Send, Sparkles, X } from 'lucide-react'
import type { AppState, Profile } from '../types/index.ts'
import { day } from '../lib/cyfEngine.ts'
import { supabase } from '../services/backend.ts'

interface Message {
  role: 'user' | 'assistant'
  text: string
}

interface AiAssistantDrawerProps {
  open: boolean
  onClose: () => void
  profile: Profile
  state: AppState
  availablePages: string[]
  onNavigate: (page: string) => void
  onCopyRolls: (rolls: string[]) => void
}

export const AiAssistantDrawer: React.FC<AiAssistantDrawerProps> = ({
  open,
  onClose,
  profile,
  state,
  availablePages,
  onNavigate,
  onCopyRolls,
}) => {
  const [input, setInput] = useState('')
  const [busy, setBusy] = useState(false)
  const [messages, setMessages] = useState<Message[]>([
    {
      role: 'assistant',
      text: `Hi ${profile.name.split(' ').slice(-1)[0]}! Ask me about today's permissions, affected faculty/students, or tell me to open a page or copy today's roll numbers.`,
    },
  ])

  if (!open) return null

  const today = day()
  const scopedAssignments =
    profile.role === 'faculty'
      ? state.assignments.filter((a) => a.faculty_id === profile.faculty_id)
      : profile.role === 'hod'
        ? state.assignments.filter((a) =>
            state.letters.some((l) => l.id === a.letter_id && l.department === profile.department)
          )
        : state.assignments

  const todayPublished = scopedAssignments.filter((a) => a.date === today && a.status === 'published')
  const todayRolls = [...new Set(todayPublished.map((a) => a.roll))]

  const runLocalFallback = (q: string): { reply: string; action?: any } => {
    const lower = q.toLowerCase()
    if (lower.includes('copy') && lower.includes('roll')) {
      return {
        reply: todayRolls.length
          ? `Copied ${todayRolls.length} eligible roll number(s) for today: ${todayRolls.join(', ')}.`
          : 'There are no eligible roll numbers scheduled for today.',
        action: todayRolls.length ? { type: 'copy_today_rolls' } : null,
      }
    }
    const pageMatch = availablePages.find((p) => lower.includes(p.toLowerCase()))
    if (pageMatch) {
      return {
        reply: `Opening ${pageMatch} for you.`,
        action: { type: 'navigate', page: pageMatch },
      }
    }
    if (lower.includes('upload') && availablePages.includes('Upload Permission')) {
      return {
        reply: 'Opening the 5-step Upload Permission workflow.',
        action: { type: 'navigate', page: 'Upload Permission' },
      }
    }
    if (lower.includes('faculty') || lower.includes('teacher') || lower.includes('affected')) {
      const facList = [...new Set(todayPublished.map((a) => `${a.faculty_name} (${a.faculty_id})`))]
      return {
        reply: facList.length
          ? `Today (${today}), ${facList.length} faculty member(s) have approved student permissions: ${facList.join(', ')}.`
          : `No faculty members have active student permissions scheduled for today (${today}).`,
      }
    }
    if (lower.includes('upcoming') || lower.includes('tomorrow') || lower.includes('future')) {
      const upcoming = scopedAssignments.filter((a) => a.date > today && a.status === 'published')
      const upRolls = [...new Set(upcoming.map((a) => a.roll))]
      return {
        reply: upcoming.length
          ? `There are ${upcoming.length} upcoming period record(s) for ${upRolls.length} student(s) (${upRolls.slice(0, 10).join(', ')}).`
          : 'There are no upcoming permissions scheduled after today.',
      }
    }
    if (lower.includes('revok')) {
      const rev = scopedAssignments.filter((a) => a.status === 'revoked')
      return {
        reply: `There are ${rev.length} revoked student-period record(s) in your ${profile.role.toUpperCase()} scope.`,
      }
    }
    if (lower.includes('today') || lower.includes('how many') || lower.includes('student') || lower.includes('roll')) {
      const courses = [...new Set(todayPublished.map((a) => `${a.course} (${a.period})`))]
      return {
        reply: todayRolls.length
          ? `Today (${today}): ${todayRolls.length} student(s) [${todayRolls.join(', ')}] across ${courses.join(', ')}.`
          : `No students have approved permissions for today (${today}).`,
      }
    }
    return {
      reply: `In your ${profile.role.toUpperCase()} scope: ${todayRolls.length} student(s) today, ${scopedAssignments.filter((a) => a.date > today && a.status === 'published').length} upcoming records, and ${scopedAssignments.filter((a) => a.status === 'published').length} total published records. Try asking "Which faculty are affected today?", "Any upcoming permissions?", "Copy today's rolls", or "Open Reports".`,
    }
  }

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault()
    const q = input.trim()
    if (!q || busy) return
    setInput('')
    setMessages((prev) => [...prev, { role: 'user', text: q }])
    setBusy(true)

    try {
      let result: { reply: string; action?: any } | null = null
      if (supabase) {
        const { data, error } = await supabase.functions.invoke('ai-assistant', {
          body: {
            question: q,
            role: profile.role,
            department: profile.department,
            availablePages,
            contextSummary: {
              today,
              todayStudentCount: todayRolls.length,
              todayRolls: todayRolls.slice(0, 50),
              todayPeriodCount: todayPublished.length,
              totalPublishedRecords: scopedAssignments.filter((a) => a.status === 'published').length,
              totalStudents: profile.role === 'admin' ? state.students.length : undefined,
              totalFaculty: profile.role === 'admin' ? state.faculty.length : undefined,
            },
          },
        })
        if (!error && data?.reply) result = data
      }

      if (!result) result = runLocalFallback(q)

      if (result.action?.type === 'navigate' && availablePages.includes(result.action.page)) {
        onNavigate(result.action.page)
      } else if (result.action?.type === 'copy_today_rolls' && todayRolls.length) {
        onCopyRolls(todayRolls)
      }

      setMessages((prev) => [...prev, { role: 'assistant', text: result!.reply }])
    } catch {
      const fallback = runLocalFallback(q)
      setMessages((prev) => [...prev, { role: 'assistant', text: fallback.reply }])
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="fixed inset-y-0 right-0 z-50 w-full max-w-sm p-3 flex">
      <div className="card-surface w-full flex flex-col overflow-hidden">
        <div className="px-5 py-4 border-b border-[#ece8f6] dark:border-white/10 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-full bg-gradient-to-br from-[#7849eb] to-[#2dc49a] text-white flex items-center justify-center">
              <Sparkles size={17} />
            </div>
            <div>
              <strong className="block text-sm font-bold">AttendSync AI Assistant</strong>
              <span className="text-[11px] text-[#858197] uppercase">{profile.role} Scope</span>
            </div>
          </div>
          <button
            type="button"
            aria-label="Close AI Assistant"
            onClick={onClose}
            className="p-1.5 rounded-full hover:bg-[#f2edfc] dark:hover:bg-white/10"
          >
            <X size={18} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-3 text-xs">
          {messages.map((m, idx) => (
            <div
              key={idx}
              className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}
            >
              <div
                className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 leading-relaxed ${
                  m.role === 'user'
                    ? 'bg-[#7849eb] text-white'
                    : 'bg-[#f5f3fa] dark:bg-[#241e3d] text-[#211c39] dark:text-[#f2f0fa]'
                }`}
              >
                {m.role === 'assistant' && (
                  <Bot size={13} className="inline mr-1.5 text-[#7849eb] -mt-0.5" />
                )}
                {m.text}
              </div>
            </div>
          ))}
        </div>

        <form
          onSubmit={handleSend}
          className="p-3 border-t border-[#ece8f6] dark:border-white/10 flex items-center gap-2"
        >
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask a question or give a command…"
            className="input-field !rounded-full !py-2 !text-xs flex-1"
          />
          <button
            type="submit"
            disabled={busy || !input.trim()}
            className="btn-primary !p-2.5 !rounded-full shrink-0"
            aria-label="Send"
          >
            <Send size={15} />
          </button>
        </form>
      </div>
    </div>
  )
}
