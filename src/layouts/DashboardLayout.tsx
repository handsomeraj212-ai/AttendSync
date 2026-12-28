import React from 'react'
import {
  Bell,
  CalendarDays,
  ChevronRight,
  Download,
  GraduationCap,
  LogOut,
  Menu,
  Moon,
  Search,
  Sparkles,
  Sun,
  X,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import type { Profile, Role } from '../types/index.ts'
import { demoProfiles } from '../lib/syntheticData.ts'

export interface NavItem {
  id: string
  label: string
  icon: LucideIcon
  badge?: number
}

interface DashboardLayoutProps {
  profile: Profile
  navItems: NavItem[]
  activePage: string
  onNavigate: (pageId: string) => void
  isDemo: boolean
  onSwitchDemoRole: (role: Role) => void
  onResetOrSignOut: () => void
  unreadCount: number
  onBellClick: () => void
  darkMode: boolean
  onToggleDarkMode: () => void
  globalSearch: string
  onGlobalSearchChange: (q: string) => void
  installPrompt: any
  onInstallApp: () => void
  onOpenAiAssistant?: () => void
  children: React.ReactNode
}

export const DashboardLayout: React.FC<DashboardLayoutProps> = ({
  profile,
  navItems,
  activePage,
  onNavigate,
  isDemo,
  onSwitchDemoRole,
  onResetOrSignOut,
  unreadCount,
  onBellClick,
  darkMode,
  onToggleDarkMode,
  globalSearch,
  onGlobalSearchChange,
  installPrompt,
  onInstallApp,
  onOpenAiAssistant,
  children,
}) => {
  const [mobileOpen, setMobileOpen] = React.useState(false)

  const initials = profile.name
    .split(' ')
    .filter(Boolean)
    .slice(-2)
    .map((p) => p[0])
    .join('')
    .toUpperCase()

  const activeNav = navItems.find((n) => n.id === activePage)

  const handleNav = (id: string) => {
    onNavigate(id)
    setMobileOpen(false)
  }

  return (
    <div className="min-h-screen bg-[#f5f5f9] dark:bg-[#120f21] text-[#211c39] dark:text-[#f2f0fa] flex max-w-[1760px] mx-auto p-2.5 md:p-4 gap-3 md:gap-4">
      {/* Mobile Backdrop */}
      {mobileOpen && (
        <button
          type="button"
          aria-label="Close navigation"
          onClick={() => setMobileOpen(false)}
          className="fixed inset-0 z-40 bg-[#1a102b]/50 backdrop-blur-[1px] lg:hidden"
        />
      )}

      {/* Sidebar */}
      <aside
        className={`fixed lg:sticky top-2.5 md:top-4 left-2.5 z-50 h-[calc(100dvh-20px)] lg:h-[calc(100vh-32px)] w-[248px] shrink-0 card-surface p-4 flex flex-col transition-transform duration-200 ${
          mobileOpen ? 'translate-x-0' : '-translate-x-[115%] lg:translate-x-0'
        }`}
      >
        <div className="flex items-center justify-between gap-2 px-1 pb-5">
          <div className="flex items-center gap-2.5">
            <div
              className="w-10 h-10 rounded-xl text-white flex items-center justify-center shadow-glow shrink-0"
              style={{ background: 'linear-gradient(145deg, #322050 0%, #7849eb 100%)' }}
            >
              <CalendarDays size={21} />
            </div>
            <div>
              <strong className="block text-[16px] font-extrabold tracking-tight leading-tight">
                AttendSync<span className="text-[#7849eb]"> AI</span>
              </strong>
              <span className="text-[10px] font-medium text-[#858197]">CYF Permission Suite</span>
            </div>
          </div>
          <button
            type="button"
            aria-label="Close menu"
            onClick={() => setMobileOpen(false)}
            className="lg:hidden p-1.5 rounded-full hover:bg-[#f2edfc] dark:hover:bg-[#2a2347]"
          >
            <X size={18} />
          </button>
        </div>

        {/* Campus Workspace Badge */}
        <div className="flex items-center gap-2.5 bg-[#f5f3fa] dark:bg-[#241e3d] rounded-2xl p-3 mb-4">
          <div className="w-8 h-8 rounded-full bg-[#e9e0fc] dark:bg-[#342a59] text-[#7849eb] flex items-center justify-center shrink-0">
            <GraduationCap size={17} />
          </div>
          <div className="min-w-0">
            <strong className="block text-xs font-bold truncate">Aditya University</strong>
            <span className="block text-[11px] text-[#858197] truncate">
              {profile.role === 'admin' ? 'Central Administration' : `${profile.department} Department`}
            </span>
          </div>
        </div>

        {/* Navigation Links */}
        <nav className="flex-1 overflow-y-auto space-y-1 pr-0.5">
          {navItems.map((item) => {
            const Icon = item.icon
            const isActive = item.id === activePage
            return (
              <button
                key={item.id}
                type="button"
                aria-current={isActive ? 'page' : undefined}
                onClick={() => handleNav(item.id)}
                className={`w-full flex items-center justify-between gap-2.5 px-3 py-2.5 rounded-xl text-xs font-semibold transition-all ${
                  isActive
                    ? 'text-white shadow-glow'
                    : 'text-[#6c647e] dark:text-[#b2abc9] hover:bg-[#f2edfc] dark:hover:bg-[#272142] hover:text-[#6a43d2]'
                }`}
                style={
                  isActive
                    ? { background: 'linear-gradient(130deg, #322050 0%, #7849eb 88%)' }
                    : undefined
                }
              >
                <span className="flex items-center gap-2.5 truncate">
                  <Icon size={17} className="shrink-0" />
                  <span className="truncate">{item.label}</span>
                </span>
                {item.badge !== undefined && item.badge > 0 && (
                  <span
                    className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                      isActive
                        ? 'bg-white/20 text-white'
                        : 'bg-[#7849eb]/15 text-[#7849eb] dark:text-[#c9b7ff]'
                    }`}
                  >
                    {item.badge}
                  </span>
                )}
              </button>
            )
          })}
        </nav>

        {/* Bottom Demo Switcher (ONLY in Demo Mode) + Sign Out / Reset */}
        <div className="pt-3 mt-3 border-t border-[#efedf6] dark:border-[#2a2444] space-y-2">
          {isDemo && (
            <div className="bg-[#f5f3fa] dark:bg-[#241e3d] p-2.5 rounded-2xl">
              <label className="block text-[10px] font-bold uppercase tracking-wider text-[#7a6d9c] dark:text-[#b8addb] mb-1">
                Demo role
                <select
                  aria-label="Demo role"
                  value={profile.role}
                  onChange={(e) => onSwitchDemoRole(e.target.value as Role)}
                  className="mt-1 w-full rounded-xl border border-[#e3dcf2] dark:border-[#39305c] bg-white dark:bg-[#171329] px-2.5 py-1.5 text-xs font-semibold text-[#211c39] dark:text-white focus:outline-none focus:border-[#7849eb]"
                >
                  {demoProfiles.map((p) => (
                    <option key={p.role} value={p.role}>
                      {p.role.toUpperCase()} — {p.name.split(' ').slice(-1)[0]}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          )}

          <button
            type="button"
            onClick={onResetOrSignOut}
            className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-xs font-semibold text-[#716986] dark:text-[#b2abc9] hover:bg-[#fff0f4] hover:text-[#b43658] dark:hover:bg-[#3a1a27] transition-colors"
          >
            <LogOut size={16} />
            {isDemo ? 'Reset demo data' : 'Sign out'}
          </button>
        </div>
      </aside>

      {/* Main Content Column */}
      <div className="flex-1 min-w-0 flex flex-col gap-4">
        {/* Top Bar */}
        <header className="sticky top-2.5 md:top-4 z-30 card-surface px-3.5 md:px-5 h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              aria-label="Open navigation"
              onClick={() => setMobileOpen(true)}
              className="lg:hidden w-9 h-9 rounded-full border border-[#ebe7f4] dark:border-[#332c52] flex items-center justify-center hover:bg-[#f2edfc]"
            >
              <Menu size={18} />
            </button>
            <span className="hidden sm:inline text-xs text-[#8e88a3]">Workspace</span>
            <ChevronRight size={14} className="hidden sm:inline text-[#b5afc7]" />
            <strong className="text-sm font-bold truncate">
              {activeNav?.label || activePage}
            </strong>
          </div>

          {/* Global Search Input */}
          <div className="hidden md:flex items-center gap-2 bg-[#f5f4fa] dark:bg-[#241e3d] border border-[#eae6f4] dark:border-[#342c54] rounded-full px-3.5 py-1.5 w-64 lg:w-80">
            <Search size={15} className="text-[#8e78c9] shrink-0" />
            <input
              type="search"
              value={globalSearch}
              onChange={(e) => onGlobalSearchChange(e.target.value)}
              placeholder="Global search rolls, courses, letters…"
              className="bg-transparent border-0 text-xs w-full focus:outline-none text-[#211c39] dark:text-white placeholder-[#9a94ad]"
            />
          </div>

          <div className="flex items-center gap-2">
            {isDemo && (
              <span className="hidden sm:inline-flex items-center px-2.5 py-1 rounded-full text-[10px] font-bold bg-[#f2edfc] dark:bg-[#2c2350] text-[#7849eb] dark:text-[#cbb9ff]">
                DEMO · Synthetic
              </span>
            )}

            {installPrompt && (
              <button
                type="button"
                onClick={onInstallApp}
                className="btn-secondary !py-1.5 !px-3 !text-xs hidden sm:inline-flex"
              >
                <Download size={14} /> Install
              </button>
            )}

            {onOpenAiAssistant && (
              <button
                type="button"
                aria-label="AI Assistant"
                onClick={onOpenAiAssistant}
                className="btn-secondary !py-1.5 !px-3 !text-xs"
              >
                <Sparkles size={14} className="text-[#7849eb]" />
                <span className="hidden sm:inline">Ask AI</span>
              </button>
            )}

            <button
              type="button"
              aria-label="Toggle dark mode"
              onClick={onToggleDarkMode}
              className="w-9 h-9 rounded-full border border-[#ebe7f4] dark:border-[#332c52] flex items-center justify-center text-[#5b4d78] dark:text-[#d0c7eb] hover:bg-[#f2edfc] dark:hover:bg-[#2a2347]"
            >
              {darkMode ? <Sun size={17} /> : <Moon size={17} />}
            </button>

            <button
              type="button"
              aria-label="Notifications"
              onClick={onBellClick}
              className="relative w-9 h-9 rounded-full border border-[#ebe7f4] dark:border-[#332c52] flex items-center justify-center text-[#5b4d78] dark:text-[#d0c7eb] hover:bg-[#f2edfc] dark:hover:bg-[#2a2347]"
            >
              <Bell size={17} />
              {unreadCount > 0 && (
                <span className="absolute -top-0.5 -right-0.5 w-4 h-4 rounded-full bg-[#2dc49a] text-white text-[10px] font-bold flex items-center justify-center">
                  {unreadCount > 9 ? '9+' : unreadCount}
                </span>
              )}
            </button>

            <div className="flex items-center gap-2 pl-1">
              <div className="w-9 h-9 rounded-full bg-gradient-to-br from-[#ede6ff] to-[#d9cbfb] dark:from-[#3d2d6b] dark:to-[#291e4a] text-[#6745c3] dark:text-[#ddd1ff] flex items-center justify-center text-xs font-bold shrink-0">
                {initials}
              </div>
              <div className="hidden xl:block leading-tight">
                <strong className="block text-xs font-bold">{profile.name}</strong>
                <span className="text-[10px] font-semibold text-[#858197] uppercase">
                  {profile.role}
                </span>
              </div>
            </div>
          </div>
        </header>

        {/* Page Body */}
        <main className="flex-1 px-1 md:px-2 pb-10">{children}</main>
      </div>
    </div>
  )
}
