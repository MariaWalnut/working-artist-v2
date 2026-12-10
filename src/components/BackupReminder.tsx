import { useState } from 'react'
import { useLocation } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../db/db'
import { downloadBackup } from '../lib/backup'
import { shouldRemind, snoozeReminder, daysSinceBackup } from '../lib/backupReminder'

// An app-wide banner that appears when the studio has content but hasn't been backed up in a
// while. One tap downloads a backup; "Later" quietens it for a few days. Hidden on the Account
// page (the backup controls live there) and in demos (handled by shouldRemind).
export function BackupReminder() {
  const location = useLocation()
  const [hidden, setHidden] = useState(false)
  const [busy, setBusy] = useState(false)

  // Enough signal that the studio holds real work worth protecting.
  const count = useLiveQuery(async () => {
    const [works, projects, invoices, press, events, contacts] = await Promise.all([
      db.works.count(), db.projects.count(), db.invoices.count(),
      db.pressEntries.count(), db.eventEntries.count(), db.contacts.count(),
    ])
    return works + projects + invoices + press + events + contacts
  }, [])

  if (hidden || count === undefined) return null
  if (location.pathname === '/account') return null
  if (!shouldRemind(count > 0)) return null

  const since = daysSinceBackup()
  const line = since === null
    ? "You haven't kept a backup yet. Download a copy so your studio is safe if this browser ever clears its data."
    : `It has been ${since} days since your last backup.`

  async function backUpNow() {
    setBusy(true)
    try { await downloadBackup(); setHidden(true) }
    catch { /* leave the banner up so they can try again */ }
    finally { setBusy(false) }
  }
  function later() { snoozeReminder(); setHidden(true) }

  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 12, background: '#FFFBE6', border: '1px solid #F3E6B3', borderRadius: 12, padding: '12px 16px', marginBottom: 16 }}>
      <span style={{ fontSize: 12, color: 'var(--wa-text-2)', lineHeight: 1.5 }}>
        <strong style={{ color: 'var(--wa-ink)', fontWeight: 600 }}>Back up your studio.</strong> {line}
      </span>
      <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexShrink: 0 }}>
        <button disabled={busy} onClick={() => void backUpNow()} style={{ background: 'var(--wa-black)', color: '#FFFFFF', border: 'none', borderRadius: 8, padding: '7px 14px', fontSize: 10, fontWeight: 600, letterSpacing: '0.06em', textTransform: 'uppercase', cursor: 'pointer', opacity: busy ? 0.5 : 1 }}>
          {busy ? 'Backing up…' : 'Back up now'}
        </button>
        <button disabled={busy} onClick={later} style={{ background: 'none', border: 'none', fontSize: 12, color: 'var(--wa-muted)', cursor: 'pointer' }}>Later</button>
      </div>
    </div>
  )
}
