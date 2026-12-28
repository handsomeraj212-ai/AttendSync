import React, { useState } from 'react'
import { ArrowRight, CalendarDays, Lock, ShieldCheck } from 'lucide-react'

interface LoginPageProps {
  onSignIn: (email: string, password: string) => Promise<void>
  onOAuthSignIn?: (provider: 'google' | 'azure') => Promise<void>
  busy: boolean
  error: string
}

export const LoginPage: React.FC<LoginPageProps> = ({ onSignIn, onOAuthSignIn, busy, error }) => {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    void onSignIn(email, password)
  }

  return (
    <div className="min-h-screen bg-[#f5f5f9] dark:bg-[#120f21] flex items-center justify-center p-4">
      <div className="w-full max-w-md card-surface p-8 md:p-9">
        <div className="flex items-center gap-3 mb-6">
          <div
            className="w-12 h-12 rounded-2xl text-white flex items-center justify-center shadow-glow"
            style={{ background: 'linear-gradient(135deg, #322050 0%, #7849eb 100%)' }}
          >
            <CalendarDays size={24} />
          </div>
          <div>
            <h1 className="text-xl font-extrabold tracking-tight text-[#211c39] dark:text-white">
              AttendSync <span className="text-[#7849eb]">AI</span>
            </h1>
            <p className="text-xs text-[#858197]">Aditya University · Staff Portal</p>
          </div>
        </div>

        <div className="mb-6 rounded-2xl bg-[#f2edfc] dark:bg-[#241e3d] p-3.5 text-xs text-[#4f3699] dark:text-[#cbb9ff] flex items-start gap-2.5">
          <ShieldCheck size={17} className="shrink-0 mt-0.5 text-[#7849eb]" />
          <div>
            <strong className="block font-semibold">Authorized Staff Access Only</strong>
            Public registration and student logins are disabled. Use your college-issued Admin, HOD, or Faculty credentials.
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-[#554969] dark:text-[#c7c0de] mb-1.5">
              Official Email Address
            </label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="staff@adityauniversity.edu.in"
              className="input-field"
              autoComplete="username"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#554969] dark:text-[#c7c0de] mb-1.5">
              Password
            </label>
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="input-field"
              autoComplete="current-password"
            />
          </div>

          {error && (
            <div
              role="alert"
              className="rounded-xl bg-[#fff0f4] border border-[#f5d0dc] text-[#a43758] px-3.5 py-2.5 text-xs font-medium"
            >
              {error}
            </div>
          )}

          <button type="submit" disabled={busy} className="btn-primary w-full !py-3 mt-2">
            <Lock size={16} />
            {busy ? 'Authenticating…' : 'Sign in to AttendSync AI'}
            <ArrowRight size={16} />
          </button>
        </form>

        {onOAuthSignIn && (
          <div className="mt-5 pt-5 border-t border-[#ece8f5] dark:border-[#2d264a] space-y-2.5">
            <p className="text-[11px] font-semibold text-center text-[#858197] uppercase tracking-wider">
              Or sign in with institutional SSO
            </p>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                disabled={busy}
                onClick={() => void onOAuthSignIn('google')}
                className="btn-secondary !py-2.5 !text-xs w-full"
              >
                Google
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void onOAuthSignIn('azure')}
                className="btn-secondary !py-2.5 !text-xs w-full"
              >
                Microsoft
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
