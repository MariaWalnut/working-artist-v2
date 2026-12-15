import { useEffect, useSyncExternalStore } from 'react'
import { exportData, markBackedUp } from './backup'

// Automatic backup to a folder the artist grants once (File System Access API).
// Supported on Chromium desktop browsers (Chrome, Edge, Brave, Opera) only — not Safari,
// Firefox or any iPhone/iPad, where the manual "Back up now" nudge stays the safety net.
// The whole studio is written to the folder as JSON: an always-current `latest` file plus
// one dated file per day, keeping the last KEEP days of history. Nothing leaves the device.

const INTERVAL_MS = 10 * 60_000 // write at most this often while the app is open
const KEEP = 14 // dated backup files to retain
const LATEST = 'working-artist-latest.json'
const KV_DB = 'wa-autobackup'

// --- minimal File System Access typings (not yet in the TS DOM lib everywhere) ---
type PermState = 'granted' | 'denied' | 'prompt'
interface FsWritable { write(data: string): Promise<void>; close(): Promise<void> }
interface FsFileHandle { createWritable(): Promise<FsWritable> }
interface FsDirHandle {
  name: string
  getFileHandle(name: string, opts?: { create?: boolean }): Promise<FsFileHandle>
  removeEntry(name: string, opts?: { recursive?: boolean }): Promise<void>
  keys(): AsyncIterableIterator<string>
  queryPermission(opts?: { mode?: 'read' | 'readwrite' }): Promise<PermState>
  requestPermission(opts?: { mode?: 'read' | 'readwrite' }): Promise<PermState>
}
type Picker = (opts?: { mode?: 'read' | 'readwrite'; id?: string }) => Promise<FsDirHandle>

function picker(): Picker | undefined {
  if (typeof window === 'undefined') return undefined
  return (window as unknown as { showDirectoryPicker?: Picker }).showDirectoryPicker
}

export function supportsFolderBackup(): boolean {
  return typeof picker() === 'function'
}

// --- tiny IndexedDB key/value store (kept apart from the studio's Dexie DB) ---
function openKv(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const r = indexedDB.open(KV_DB, 1)
    r.onupgradeneeded = () => r.result.createObjectStore('kv')
    r.onsuccess = () => resolve(r.result)
    r.onerror = () => reject(r.error)
  })
}
async function kvGet<T>(key: string): Promise<T | undefined> {
  const db = await openKv()
  try {
    return await new Promise<T | undefined>((resolve, reject) => {
      const rq = db.transaction('kv', 'readonly').objectStore('kv').get(key)
      rq.onsuccess = () => resolve(rq.result as T | undefined)
      rq.onerror = () => reject(rq.error)
    })
  } finally { db.close() }
}
async function kvSet(key: string, val: unknown): Promise<void> {
  const db = await openKv()
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction('kv', 'readwrite')
      tx.objectStore('kv').put(val, key)
      tx.oncomplete = () => resolve()
      tx.onerror = () => reject(tx.error)
    })
  } finally { db.close() }
}
async function kvDel(key: string): Promise<void> {
  const db = await openKv()
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction('kv', 'readwrite')
      tx.objectStore('kv').delete(key)
      tx.oncomplete = () => resolve()
      tx.onerror = () => reject(tx.error)
    })
  } finally { db.close() }
}

type Meta = { lastHash: string; lastSavedAt: number }

// --- observable status for the UI ---
export type AutoBackupStatus = {
  supported: boolean
  folderName: string | null // null when no folder has been chosen
  permission: PermState | 'unknown'
  lastSavedAt: number | null
  busy: boolean
  error: string | null
}

let status: AutoBackupStatus = {
  supported: supportsFolderBackup(),
  folderName: null,
  permission: 'unknown',
  lastSavedAt: null,
  busy: false,
  error: null,
}
const listeners = new Set<() => void>()
function set(patch: Partial<AutoBackupStatus>): void {
  status = { ...status, ...patch }
  for (const l of listeners) l()
}
function subscribe(fn: () => void): () => void {
  listeners.add(fn)
  return () => { listeners.delete(fn) }
}
function snapshot(): AutoBackupStatus { return status }

// djb2 — cheap content signature so an unchanged studio isn't rewritten each tick.
function hash(s: string): string {
  let h = 5381
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0
  return (h >>> 0).toString(16)
}
function dateStamp(d = new Date()): string {
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}

let cachedDir: FsDirHandle | null = null
let writing = false

async function writeFile(dir: FsDirHandle, name: string, data: string): Promise<void> {
  const fh = await dir.getFileHandle(name, { create: true })
  const w = await fh.createWritable()
  await w.write(data)
  await w.close()
}

async function prune(dir: FsDirHandle): Promise<void> {
  const re = /^working-artist-backup-\d{4}-\d{2}-\d{2}\.json$/
  const names: string[] = []
  for await (const key of dir.keys()) if (re.test(key)) names.push(key)
  names.sort()
  for (let i = 0; i < names.length - KEEP; i++) {
    try { await dir.removeEntry(names[i]) } catch { /* a file we can't remove is not worth failing over */ }
  }
}

async function doWrite(dir: FsDirHandle): Promise<void> {
  if (writing) return
  writing = true
  set({ busy: true, error: null })
  try {
    const perm = await dir.queryPermission({ mode: 'readwrite' })
    if (perm !== 'granted') { set({ permission: perm, folderName: dir.name, busy: false }); return }
    const json = await exportData()
    const h = hash(json)
    const meta = await kvGet<Meta>('meta')
    if (meta?.lastHash === h) {
      set({ busy: false, permission: 'granted', folderName: dir.name, lastSavedAt: meta.lastSavedAt })
      return
    }
    await writeFile(dir, LATEST, json)
    await writeFile(dir, `working-artist-backup-${dateStamp()}.json`, json)
    await prune(dir)
    const now = Date.now()
    await kvSet('meta', { lastHash: h, lastSavedAt: now })
    markBackedUp(now) // keeps the manual reminder quiet while auto-backup is working
    set({ busy: false, permission: 'granted', folderName: dir.name, lastSavedAt: now, error: null })
  } catch (e) {
    set({ busy: false, error: e instanceof Error ? e.message : 'Backup failed.' })
  } finally {
    writing = false
  }
}

// --- actions the Account UI calls (each from a user click, as the API requires) ---
export async function chooseFolder(): Promise<void> {
  const p = picker()
  if (!p) return
  try {
    const dir = await p({ mode: 'readwrite', id: 'wa-backups' })
    cachedDir = dir
    await kvSet('dir', dir)
    await kvDel('meta') // a new folder starts its own history
    set({ folderName: dir.name, permission: 'granted', error: null })
    await doWrite(dir)
  } catch (e) {
    if (e instanceof DOMException && e.name === 'AbortError') return // the picker was dismissed
    set({ error: e instanceof Error ? e.message : 'Could not open that folder.' })
  }
}

export async function reconnect(): Promise<void> {
  const dir = cachedDir ?? await kvGet<FsDirHandle>('dir')
  if (!dir) return
  cachedDir = dir
  try {
    const perm = await dir.requestPermission({ mode: 'readwrite' })
    set({ permission: perm, folderName: dir.name })
    if (perm === 'granted') await doWrite(dir)
  } catch (e) {
    set({ error: e instanceof Error ? e.message : 'Could not reconnect to that folder.' })
  }
}

export async function disableAutoBackup(): Promise<void> {
  cachedDir = null
  await kvDel('dir')
  await kvDel('meta')
  set({ folderName: null, permission: 'unknown', lastSavedAt: null, error: null })
}

// --- scheduler: runs for the lifetime of the signed-in app ---
let started = false

async function loadDir(): Promise<FsDirHandle | null> {
  if (cachedDir) return cachedDir
  cachedDir = (await kvGet<FsDirHandle>('dir')) ?? null
  return cachedDir
}

async function tick(): Promise<void> {
  const dir = await loadDir()
  if (!dir) return
  try {
    const perm = await dir.queryPermission({ mode: 'readwrite' })
    if (perm !== 'granted') { set({ permission: perm, folderName: dir.name }); return }
  } catch { return }
  await doWrite(dir)
}

function start(): void {
  if (started || !supportsFolderBackup()) return
  started = true
  void (async () => {
    const meta = await kvGet<Meta>('meta')
    if (meta?.lastSavedAt) set({ lastSavedAt: meta.lastSavedAt })
    const dir = await loadDir()
    if (!dir) return
    let perm: PermState = 'prompt'
    try { perm = await dir.queryPermission({ mode: 'readwrite' }) } catch { /* treat as prompt */ }
    set({ folderName: dir.name, permission: perm })
    if (perm === 'granted') setTimeout(() => { void doWrite(dir) }, 4000) // let the app settle, then save
  })()
  setInterval(() => { void tick() }, INTERVAL_MS)
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') void tick() })
  window.addEventListener('pagehide', () => { void tick() })
}

// Call once from the signed-in shell. Does nothing in demo mode or on unsupported browsers.
export function useAutoBackup(enabled = true): void {
  useEffect(() => { if (enabled) start() }, [enabled])
}

export function useAutoBackupStatus(): AutoBackupStatus {
  return useSyncExternalStore(subscribe, snapshot, snapshot)
}
