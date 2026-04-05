import { useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import {
  Activity,
  History,
  ChevronLeft,
  ChevronRight,
  ShieldCheck,
  LayoutDashboard,
  GitBranch,
  AlertTriangle,
  DollarSign,
  Wrench,
  ImageIcon,
} from 'lucide-react'
import { useApp } from '../context/AppContext.jsx'

function NavItem({ icon: Icon, label, to, active, disabled, collapsed }) {
  const [hovered, setHovered] = useState(false)

  const content = (
    <div
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      className="relative"
    >
      <div
        className={`
          w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium
          transition-all duration-200 relative
          ${active
            ? 'bg-sidebar-accent text-sidebar-foreground'
            : disabled
              ? 'text-muted-foreground opacity-35 cursor-not-allowed'
              : 'text-muted-foreground hover:text-sidebar-foreground hover:bg-sidebar-accent/50 cursor-pointer'
          }
          ${collapsed ? 'justify-center px-2' : ''}
        `}
      >
        <span
          className={`
            absolute left-0 top-1/2 -translate-y-1/2 w-1 h-6 rounded-r-full bg-accent
            transition-all duration-300
            ${active ? 'opacity-100' : 'opacity-0'}
          `}
        />

        <Icon
          className={`w-5 h-5 shrink-0 transition-transform duration-200 ${
            active ? 'text-accent' : hovered && !disabled ? 'scale-110' : ''
          }`}
        />

        {!collapsed && (
          <span className="whitespace-nowrap transition-all duration-300">
            {label}
          </span>
        )}
      </div>

      {hovered && !disabled && collapsed && (
        <div
          className="absolute left-14 top-1/2 -translate-y-1/2 z-50 pointer-events-none"
          style={{ whiteSpace: 'nowrap' }}
        >
          <div className="bg-card border border-border text-foreground text-xs rounded-lg px-2.5 py-1.5 shadow-lg">
            {label}
          </div>
        </div>
      )}
    </div>
  )

  if (disabled) return content
  return <Link to={to} style={{ textDecoration: 'none' }}>{content}</Link>
}

export default function Shell({ children, statusBadge }) {
  const location = useLocation()
  const { analysisId, githubRepo } = useApp()
  const [collapsed, setCollapsed] = useState(false)

  const pathMatch = location.pathname.match(/^\/(?:run|overview|findings|cost|remediation|diagram)\/([^/]+)/)
  const inferredId = pathMatch ? pathMatch[1] : null
  const activeId = analysisId || inferredId

  const navItems = []

  if (location.pathname.startsWith('/run/')) {
    navItems.push({ icon: Activity, label: 'Analysis', to: location.pathname, match: '/run/' })
  }

  navItems.push(
    { icon: LayoutDashboard, label: 'Overview', to: activeId ? `/overview/${activeId}` : '#', disabled: !activeId, match: '/overview/' },
    { icon: AlertTriangle,   label: 'Findings', to: activeId ? `/findings/${activeId}` : '#', disabled: !activeId, match: '/findings/' },
    { icon: DollarSign,      label: 'Cost',     to: activeId ? `/cost/${activeId}` : '#',     disabled: !activeId, match: '/cost/' },
    { icon: Wrench,          label: 'Remediation', to: activeId ? `/remediation/${activeId}` : '#', disabled: !activeId, match: '/remediation/' },
    { icon: ImageIcon,       label: 'Diagram',  to: activeId ? `/diagram/${activeId}` : '#',  disabled: !activeId, match: '/diagram/' },
    { icon: History,         label: 'History',   to: '/history', match: '/history' },
  )

  const sectionTitles = {
    '/run/': 'Analysis in Progress',
    '/overview/': 'WAF Dashboard',
    '/findings/': 'Findings',
    '/cost/': 'Cost Analysis',
    '/remediation/': 'Remediation',
    '/diagram/': 'Diagram',
    '/history': 'Run History',
  }
  let pageTitle = 'Dashboard'
  for (const [prefix, title] of Object.entries(sectionTitles)) {
    if (location.pathname.startsWith(prefix) || location.pathname === prefix.replace('/', '')) {
      pageTitle = title
      break
    }
  }

  const repoDisplay = githubRepo
    ? githubRepo.replace(/^https?:\/\//, '')
    : null

  return (
    <div className="flex min-h-screen bg-background">

      {/* Sidebar */}
      <aside
        className={`
          fixed left-0 top-0 z-40 h-screen bg-sidebar border-r border-sidebar-border
          flex flex-col transition-all duration-300 ease-out
          ${collapsed ? 'w-[72px]' : 'w-[260px]'}
        `}
      >
        {/* Logo */}
        <div className="h-16 flex items-center px-4 border-b border-sidebar-border">
          <Link to="/" style={{ textDecoration: 'none' }} className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg flex items-center justify-center shrink-0 bg-accent/10 border border-accent/20">
              <ShieldCheck className="w-5 h-5 text-accent" />
            </div>
            <span
              className={`
                font-semibold text-lg text-sidebar-foreground whitespace-nowrap
                transition-all duration-300
                ${collapsed ? 'opacity-0 w-0 overflow-hidden' : 'opacity-100'}
              `}
            >
              WARA
            </span>
          </Link>
        </div>

        {/* Nav */}
        <nav className="flex-1 px-3 py-4 space-y-1 overflow-hidden">
          {navItems.map((item) => (
            <NavItem
              key={item.label}
              icon={item.icon}
              label={item.label}
              to={item.to}
              active={location.pathname.startsWith(item.match)}
              disabled={item.disabled || false}
              collapsed={collapsed}
            />
          ))}
        </nav>

        {/* Repo info */}
        {!collapsed && repoDisplay && (
          <div className="px-4 py-3 border-t border-sidebar-border">
            <p className="text-xs text-muted-foreground font-mono truncate" title={repoDisplay}>
              {repoDisplay}
            </p>
          </div>
        )}

        {/* Collapse */}
        <div className="p-3 border-t border-sidebar-border">
          <button
            onClick={() => setCollapsed(prev => !prev)}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg text-sm text-muted-foreground hover:text-sidebar-foreground hover:bg-sidebar-accent/50 transition-all duration-200"
          >
            {collapsed ? (
              <ChevronRight className="w-5 h-5" />
            ) : (
              <>
                <ChevronLeft className="w-5 h-5" />
                <span>Collapse</span>
              </>
            )}
          </button>
        </div>
      </aside>

      {/* Right side */}
      <div
        className={`flex-1 flex flex-col transition-all duration-300 ease-out ${
          collapsed ? 'ml-[72px]' : 'ml-[260px]'
        }`}
      >
        {/* Top header */}
        <header className="h-16 border-b border-border bg-background/80 backdrop-blur-sm sticky top-0 z-30 flex items-center justify-between px-6">
          <div className="flex items-center gap-4">
            <h1 className="text-xl font-semibold text-foreground">{pageTitle}</h1>
            {statusBadge && <div className="flex items-center">{statusBadge}</div>}
          </div>
          <div className="flex items-center gap-2">
            <span className="text-xs text-muted-foreground border border-border rounded-full px-3 py-1">
              Well-Architected Review Agent
            </span>
          </div>
        </header>

        {/* Content */}
        <main className="flex-1 p-6 overflow-auto">
          {children}
        </main>
      </div>
    </div>
  )
}
