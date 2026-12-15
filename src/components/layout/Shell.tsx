import { useEffect, useState, type ReactNode } from 'react'
import { useNavigate, useLocation } from 'react-router-dom'
import { useActiveDept } from '../../lib/useDept'
import { demoField } from '../../lib/mode'
import { applyAccent } from '../../lib/accent'
import { useAutoBackup } from '../../lib/autoBackup'
import { GuidedTour } from '../GuidedTour'
import { WaitlistBar } from '../WaitlistBar'
import { BackupReminder } from '../BackupReminder'
import { PracticeName } from '../Practice'

const NAV = [
  { label: 'On My Desk', to: '/projects' },
  { label: 'Works', to: '/studio' },
  { label: 'Finance', to: '/finance' },
  { label: 'Events', to: '/projects/events' },
  { label: 'Submissions', to: '/opportunities' },
  { label: 'Manifest', to: '/manifest' },
  { label: 'Career', to: '/career' },
  { label: 'Contacts', to: '/contacts' },
  { label: 'Account', to: '/account' },
]

export function Shell({ children }: { children: ReactNode }) {
  const navigate = useNavigate()
  const location = useLocation()
  const dept = useActiveDept()
  const wordmark = dept?.name?.trim() || 'Working Artist'
  const [menuOpen, setMenuOpen] = useState(false)
  useAutoBackup(!demoField)
  useEffect(() => applyAccent(dept?.accent), [dept?.accent])
  useEffect(() => setMenuOpen(false), [location.pathname])
  useEffect(() => {
    if (!menuOpen) return
    const wide = window.matchMedia('(min-width: 1024px)')
    const close = () => { if (wide.matches) setMenuOpen(false) }
    wide.addEventListener('change', close)
    return () => wide.removeEventListener('change', close)
  }, [menuOpen])
  const isActive = (to: string) => location.pathname === to || (to !== '/projects' && location.pathname.startsWith(to)) || (to === '/projects' && /^\/projects\/\d+/.test(location.pathname))

  return (
    <div className="mx-auto flex min-h-screen max-w-[1280px] flex-col px-5 pb-16 pt-6 sm:px-9 sm:pt-8">
      <WaitlistBar />
      {!demoField && <BackupReminder />}
      {/* Top bar */}
      <header className="mb-8 flex items-center justify-between lg:items-baseline">
        <span style={{ display: 'inline-flex', alignItems: 'baseline', flexWrap: 'wrap' }}>
          <button
            onClick={() => navigate('/today')}
            style={{ fontFamily: 'Recoleta, serif', fontWeight: 400, fontSize: 18, color: 'var(--wa-ink)', background: 'none', border: 'none', cursor: 'pointer', padding: 0 }}
          >
            {wordmark}
          </button>
          <PracticeName />
          {demoField && <span style={{ fontFamily: 'var(--font-sans)', fontSize: 9, letterSpacing: '0.16em', textTransform: 'uppercase', color: 'var(--wa-muted)', marginLeft: 10 }}>Demo</span>}
        </span>
        <nav className="hidden items-baseline gap-7 lg:flex">
          {NAV.map((item) => {
            const active = isActive(item.to)
            return (
              <button
                key={item.to}
                onClick={() => navigate(item.to)}
                style={{
                  fontFamily: 'Recoleta, serif',
                  fontSize: 15,
                  color: active ? 'var(--wa-ink)' : 'var(--wa-muted)',
                  background: 'none',
                  border: 'none',
                  borderBottom: active ? '3px solid var(--accent)' : '3px solid transparent',
                  paddingBottom: active ? 3 : 0,
                  cursor: 'pointer',
                  transition: 'color 0.12s',
                }}
              >
                {item.label}
              </button>
            )
          })}
        </nav>
        <button
          className="flex items-center justify-center lg:hidden"
          aria-label={menuOpen ? 'Close menu' : 'Menu'}
          aria-expanded={menuOpen}
          onClick={() => setMenuOpen(v => !v)}
          style={{ width: 44, height: 44, marginRight: -12, marginBlock: -10, background: 'none', border: 'none', cursor: 'pointer' }}
        >
          <svg width="18" height="14" viewBox="0 0 18 14" fill="none" aria-hidden="true">
            {menuOpen
              ? <path d="M3 1l12 12M15 1L3 13" stroke="var(--wa-ink)" strokeWidth="1.6" strokeLinecap="round" />
              : <path d="M1 1h16M1 7h16M1 13h16" stroke="var(--wa-ink)" strokeWidth="1.6" strokeLinecap="round" />}
          </svg>
        </button>
      </header>

      {menuOpen && (
        <nav className="lg:hidden" style={{ marginTop: -16, borderTop: '1px solid var(--wa-line)' }}>
          {NAV.map((item, i) => {
            const active = isActive(item.to)
            return (
              <button
                key={item.to}
                onClick={() => { setMenuOpen(false); navigate(item.to) }}
                style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', width: '100%', minHeight: 48, fontFamily: 'Recoleta, serif', fontSize: 17, color: active ? 'var(--wa-ink)' : 'var(--wa-text-2)', background: 'none', border: 'none', borderBottom: i < NAV.length - 1 ? '1px solid var(--wa-line)' : 'none', padding: 0, cursor: 'pointer', textAlign: 'left' }}
              >
                {item.label}
                {active && <span style={{ width: 7, height: 7, borderRadius: '50%', background: 'var(--accent)' }} />}
              </button>
            )
          })}
        </nav>
      )}

      <main className="flex-1" style={menuOpen ? { display: 'none' } : undefined}>
      {children}
      <GuidedTour /></main>
    </div>
  )
}
