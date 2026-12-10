import { db, type AppDB } from '../db/db'
import { migrateLegacyWorks, movePressToEntries, normalizePressDates } from './works'
import { studioDbName } from './mode'

// A portable backup of the whole local database. Because the app is local-first
// (data lives only in this browser), this is how data moves between browsers,
// ports or machines, and how you keep a safety copy.
// Images stored as base64 strings (coverImage, etc.) are included automatically
// since they are plain JSON values — no Blob conversion needed.

const FORMAT = 'working-artist-v2-backup'

type Dump = {
  format: string
  v: number
  dbVersion: number
  exportedAt: string
  tables: Record<string, Record<string, unknown>[]>
}

export async function exportData(from: AppDB = db): Promise<string> {
  const dump: Dump = {
    format: FORMAT,
    v: 1,
    dbVersion: from.verno,
    exportedAt: new Date().toISOString(),
    tables: {},
  }
  for (const t of from.tables) {
    dump.tables[t.name] = (await t.toArray()) as Record<string, unknown>[]
  }
  return JSON.stringify(dump)
}

export function summarise(json: string): { rows: number; exportedAt?: string } {
  const dump = JSON.parse(json) as Dump
  if (dump?.format !== FORMAT || !dump.tables) throw new Error('Not a Working Artist backup file.')
  let rows = 0
  for (const name in dump.tables) rows += dump.tables[name]?.length ?? 0
  return { rows, exportedAt: dump.exportedAt }
}

// How many records are in the studio right now — used to warn before a restore replaces them.
export async function currentStats(from: AppDB = db): Promise<{ rows: number }> {
  let rows = 0
  for (const t of from.tables) rows += await t.count()
  return { rows }
}

export async function importData(json: string): Promise<{ rows: number }> {
  const dump = JSON.parse(json) as Dump
  if (dump?.format !== FORMAT || !dump.tables) throw new Error('Not a Working Artist backup file.')
  let rows = 0
  await db.transaction('rw', db.tables, async () => {
    for (const t of db.tables) {
      await t.clear()
      const incoming = dump.tables[t.name]
      if (Array.isArray(incoming) && incoming.length) {
        await t.bulkAdd(incoming as Parameters<typeof t.bulkAdd>[0])
        rows += incoming.length
      }
    }
    await migrateLegacyWorks(db)
    await normalizePressDates(db)
    await movePressToEntries(db)
  })
  return { rows }
}

function triggerDownload(json: string, filename: string): void {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([json], { type: 'application/json' }))
  a.download = filename
  document.body.appendChild(a)
  a.click()
  setTimeout(() => {
    URL.revokeObjectURL(a.href)
    a.remove()
  }, 1000)
}

// A file name that won't collide when more than one backup is made on the same day.
function fileStamp(d = new Date()): string {
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}`
}

export async function downloadBackup(): Promise<void> {
  const json = await exportData()
  triggerDownload(json, `working-artist-backup-${fileStamp()}.json`)
  markBackedUp()
}

// Save a copy of the studio as it is now, before a restore replaces it. Returns false
// (and saves nothing) when there is nothing to lose.
export async function snapshotCurrent(): Promise<boolean> {
  const { rows } = await currentStats()
  if (rows === 0) return false
  const json = await exportData()
  triggerDownload(json, `working-artist-before-restore-${fileStamp()}.json`)
  return true
}

// When the studio was last backed up, kept per studio so demos and separate accounts don't mix.
const LAST_BACKUP_KEY = `wa-last-backup:${studioDbName}`

export function lastBackupAt(): number | null {
  try {
    const v = localStorage.getItem(LAST_BACKUP_KEY)
    return v ? Number(v) || null : null
  } catch {
    return null
  }
}

export function markBackedUp(when: number = Date.now()): void {
  try {
    localStorage.setItem(LAST_BACKUP_KEY, String(when))
  } catch {
    /* private mode: a missed timestamp only means an extra reminder */
  }
}
