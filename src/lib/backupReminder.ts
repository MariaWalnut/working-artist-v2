import { lastBackupAt } from './backup'
import { demoField, studioDbName } from './mode'

// A gentle nudge to keep a backup. Local-first data can be lost if the browser clears its
// storage (iOS Safari in particular can do this), so an up-to-date exported copy is the
// real safety net. This only decides *when* to nudge; the export itself is the guarantee.

const DAY = 86_400_000
const REMIND_AFTER_DAYS = 14
const SNOOZE_DAYS = 3
const SNOOZE_KEY = `wa-backup-snooze:${studioDbName}`

export function daysSinceBackup(): number | null {
  const at = lastBackupAt()
  return at == null ? null : Math.floor((Date.now() - at) / DAY)
}

function snoozedUntil(): number {
  try {
    return Number(localStorage.getItem(SNOOZE_KEY)) || 0
  } catch {
    return 0
  }
}

export function snoozeReminder(): void {
  try {
    localStorage.setItem(SNOOZE_KEY, String(Date.now() + SNOOZE_DAYS * DAY))
  } catch {
    /* private mode */
  }
}

export function shouldRemind(hasData: boolean): boolean {
  if (!hasData || demoField) return false
  if (Date.now() < snoozedUntil()) return false
  const since = daysSinceBackup()
  return since === null || since >= REMIND_AFTER_DAYS
}
