import React, { useState } from 'react'
import { ArrowRight, ShieldCheck } from 'lucide-react'

interface LoginPageProps {
  onSignIn: (email: string, password: string) => Promise<void>
  onOAuthSignIn?: (provider: 'google' | 'azure') => Promise<void>
  busy: boolean
  error: string
}

export const LoginPage: React.FC<LoginPageProps> = ({
  onSignIn,
  onOAuthSignIn,
  busy,
  error,
}) => {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    void onSignIn(email, password)
  }

  return (
    <div className="min-h-screen bg-[#f5f5f9] dark:bg-[#120f21] flex items-center justify-center p-3 sm:p-6">
      <div className="w-full max-w-5xl bg-white dark:bg-[#1c1830] rounded-[32px] border border-[#eceaf4] dark:border-[#2c2647] shadow-soft px-6 py-7 sm:px-12 sm:py-10 flex flex-col justify-between min-h-[620px]">
        {/* Top Header */}
        <header className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5 text-sm">
            <strong className="text-lg font-extrabold tracking-tight text-[#211c39] dark:text-white">
              AttendSync<span className="text-[#7849eb]">.</span>
            </strong>
            <span className="hidden sm:inline text-[#858197] text-xs">/ Aditya University</span>
          </div>

          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[#f2edfc] dark:bg-[#2a224a] text-[#5e3eb8] dark:text-[#cbb9ff] text-xs font-semibold">
              <ShieldCheck size={14} /> Staff Portal
            </span>
          </div>
        </header>

        {/* Center Hero + Two-Column Pill Form */}
        <main className="my-auto py-8 sm:py-10 flex flex-col items-center">
          <div className="inline-flex items-center gap-2.5 px-4 py-1.5 rounded-full bg-[#f7f5fc] dark:bg-[#241e3d] border border-[#ebe6f7] dark:border-[#342c54] text-xs text-[#6d6685] dark:text-[#bdb6d6] mb-6">
            <span>
              <strong className="text-[#211c39] dark:text-white font-semibold">Authorized Staff Only</strong>{' '}
              · Admin, HOD &amp; Faculty
            </span>
            <span className="w-5 h-5 rounded-full bg-[#cbb6fa] text-[#322050] flex items-center justify-center">
              <ArrowRight size={12} />
            </span>
          </div>

          <h1 className="text-4xl sm:text-5xl font-extrabold tracking-tight text-center text-[#211c39] dark:text-white leading-[1.1]">
            Login to Your
            <br />
            Account
          </h1>
          <p className="text-xs sm:text-sm text-[#858197] text-center max-w-md mt-3 mb-9">
            Intelligent CYF Permission &amp; Attendance Management for Aditya University
          </p>

          {error && (
            <div
              role="alert"
              className="w-full max-w-2xl mb-5 rounded-2xl bg-[#fff0f4] border border-[#f5d0dc] text-[#a43758] px-4 py-3 text-xs font-medium text-center"
            >
              {error}
            </div>
          )}

          <div className="w-full max-w-2xl grid md:grid-cols-[1fr_auto_1fr] gap-4 md:gap-6 items-center">
            {/* Left: Email & Password */}
            <form onSubmit={handleSubmit} className="space-y-3">
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Official Email Address"
                autoComplete="username"
                className="w-full rounded-full border border-[#e6e2f0] dark:border-[#352e56] bg-[#faf9fd] dark:bg-[#171329] px-5 py-3.5 text-sm text-[#211c39] dark:text-white placeholder-[#8c86a0] focus:border-[#7849eb] focus:bg-white focus:outline-none focus:ring-4 focus:ring-[#7849eb]/10 transition-all"
              />
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Password"
                autoComplete="current-password"
                className="w-full rounded-full border border-[#e6e2f0] dark:border-[#352e56] bg-[#faf9fd] dark:bg-[#171329] px-5 py-3.5 text-sm text-[#211c39] dark:text-white placeholder-[#8c86a0] focus:border-[#7849eb] focus:bg-white focus:outline-none focus:ring-4 focus:ring-[#7849eb]/10 transition-all"
              />
              <button
                type="submit"
                disabled={busy}
                className="w-full rounded-full bg-[#181526] hover:bg-[#322050] text-white px-6 py-3.5 text-sm font-semibold flex items-center justify-between transition-all active:scale-[0.99] disabled:opacity-50"
              >
                <span>{busy ? 'Signing in…' : 'Login to Your Account'}</span>
                <ArrowRight size={17} />
              </button>
            </form>

            {/* Center Divider */}
            <div className="hidden md:flex items-center justify-center text-sm font-medium text-[#9e98b3] px-1">
              /
            </div>

            {/* Right: Institutional SSO */}
            <div className="space-y-3">
              {onOAuthSignIn && (
                <>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void onOAuthSignIn('google')}
                    className="w-full rounded-full border border-[#e6e2f0] dark:border-[#352e56] bg-white dark:bg-[#241e3d] hover:bg-[#faf8ff] dark:hover:bg-[#2e2650] px-5 py-3.5 text-sm font-semibold text-[#211c39] dark:text-white flex items-center gap-3 transition-all disabled:opacity-50"
                  >
                    <span className="w-5 h-5 rounded-full bg-[#f2edfc] text-[#7849eb] font-bold text-xs flex items-center justify-center shrink-0">
                      G
                    </span>
                    <span>Sign in with Google Account</span>
                  </button>

                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void onOAuthSignIn('azure')}
                    className="w-full rounded-full border border-[#e6e2f0] dark:border-[#352e56] bg-white dark:bg-[#241e3d] hover:bg-[#faf8ff] dark:hover:bg-[#2e2650] px-5 py-3.5 text-sm font-semibold text-[#211c39] dark:text-white flex items-center gap-3 transition-all disabled:opacity-50"
                  >
                    <span className="w-5 h-5 rounded-full bg-[#e7f9f3] text-[#178a6b] font-bold text-xs flex items-center justify-center shrink-0">
                      M
                    </span>
                    <span>Sign in with Microsoft Account</span>
                  </button>
                </>
              )}
            </div>
          </div>
        </main>

        {/* Footer */}
        <footer className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#9690aa] pt-4">
          <span>Staff Access Policy · Public Sign-Up Disabled</span>
          <span>© 2026 AttendSync AI · Aditya University</span>
        </footer>
      </div>
    </div>
  )
}
