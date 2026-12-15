import type { CSSProperties } from 'react'
import { useAutoBackupStatus, chooseFolder, reconnect, disableAutoBackup } from '../lib/autoBackup'

// The automatic-backup control on the Account page. Reflects live status from the autoBackup
// engine and only offers the folder flow where the browser supports it.

const lead: CSSProperties = { fontSize: 12, color: 'var(--wa-text)', lineHeight: 1.6, margin: '0 0 10px' }
const tip: CSSProperties = { fontSize: 11, color: 'var(--wa-muted)', lineHeight: 1.6, margin: '10px 0 0' }
const strong: CSSProperties = { color: 'var(--wa-ink)', fontWeight: 600 }
const primary: CSSProperties = { background: 'var(--wa-black)', borderRadius: 8, border: 'none', padding: '8px 16px', fontSize: 10, fontWeight: 600, letterSpacing: '0.08em', textTransform: 'uppercase', color: '#FFFFFF', cursor: 'pointer' }
const secondary: CSSProperties = { background: 'var(--wa-fill)', borderRadius: 8, border: 'none', padding: '8px 16px', fontSize: 10, fontWeight: 600, letterSpacing: '0.08em', textTransform: 'uppercase', color: 'var(--wa-text-2)', cursor: 'pointer' }
const ghost: CSSProperties = { background: 'none', border: 'none', fontSize: 12, color: 'var(--wa-muted)', cursor: 'pointer' }
const row: CSSProperties = { display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center' }

function savedAgo(ts: number | null): string {
  if (!ts) return ''
  const s = Math.floor((Date.now() - ts) / 1000)
  if (s < 60) return 'just now'
  const m = Math.floor(s / 60)
  if (m < 60) return `${m} min ago`
  const h = Math.floor(m / 60)
  if (h < 24) return `${h} h ago`
  return `${Math.floor(h / 24)} d ago`
}

export function AutoBackupCard() {
  const s = useAutoBackupStatus()

  if (!s.supported) {
    return (
      <p style={{ fontSize: 12, color: 'var(--wa-muted)', lineHeight: 1.6, marginBottom: 4 }}>
        <strong style={strong}>Automatic backup</strong> saves a copy to a folder on your computer and keeps it current on its own. It works in Chrome, Edge or Brave on a computer — on this browser, use Export backup below to keep a copy.
      </p>
    )
  }

  const configured = !!s.folderName
  const active = configured && s.permission === 'granted'

  return (
    <div style={{ marginBottom: 4 }}>
      {!configured && (
        <>
          <p style={lead}>
            <strong style={strong}>Automatic backup.</strong> Pick a folder once and Working Artist saves a backup there on its own — when you open it, as you work, and when you close it.
          </p>
          <button onClick={() => void chooseFolder()} style={primary}>Turn on automatic backup</button>
          <p style={tip}>
            Choose <strong style={strong}>Allow on every visit</strong> when your browser asks, so it keeps working without asking again. Tip: pick a folder inside iCloud Drive or Dropbox and your backups sync off this computer too.
          </p>
        </>
      )}

      {active && (
        <>
          <p style={lead}>
            <strong style={strong}>Automatic backup is on.</strong> Saving to <strong style={strong}>{s.folderName}</strong>
            {s.lastSavedAt ? ` · last saved ${savedAgo(s.lastSavedAt)}` : ''}{s.busy ? ' · saving…' : '.'}
          </p>
          <div style={row}>
            <button onClick={() => void chooseFolder()} style={secondary}>Change folder</button>
            <button onClick={() => void disableAutoBackup()} style={ghost}>Turn off</button>
          </div>
        </>
      )}

      {configured && !active && (
        <>
          <p style={{ ...lead, color: '#B7791F' }}>
            <strong style={{ color: '#B7791F', fontWeight: 600 }}>Automatic backup is paused.</strong> Your browser needs you to allow access to <strong style={{ color: '#B7791F', fontWeight: 600 }}>{s.folderName}</strong> again.
          </p>
          <div style={row}>
            <button onClick={() => void reconnect()} style={primary}>Reconnect</button>
            <button onClick={() => void disableAutoBackup()} style={ghost}>Turn off</button>
          </div>
        </>
      )}

      {s.error && <p style={{ fontSize: 11, color: '#E05252', margin: '10px 0 0' }}>{s.error}</p>}
    </div>
  )
}
