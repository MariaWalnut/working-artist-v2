import { SUPABASE_REF, SUPABASE_PUBLISHABLE_KEY } from './supabase'
import { demoField, userId } from './mode'

// Light, private error monitoring. When something throws, a PII-free record is sent to the
// app's own `log-error` edge function (which writes it to Supabase) so Maria can see that it
// happened. No account id, email, studio name or studio content is ever included — and never
// the URL hash or query, where auth tokens live. Logging must never throw or block the app.

const ENDPOINT = `https://${SUPABASE_REF}.supabase.co/functions/v1/log-error`
const APP = 'working-artist-v2'
const MAX_REPORTS = 10 // a crash loop reports once, not a flood

let sent = 0
const seen = new Set<string>()

// Drop record ids from the route so no identifiers leave the browser: /studio/42 -> /studio/:id
function cleanPath(p: string): string {
  return p.replace(/\/\d+(?=\/|$)/g, '/:id').slice(0, 200)
}

function mode(): string {
  return demoField ? 'demo' : userId ? 'studio' : 'signed-out'
}

export function reportError(e: unknown, context?: string): void {
  try {
    if (sent >= MAX_REPORTS) return
    const err = e instanceof Error ? e : null
    const raw = err?.message ?? (typeof e === 'string' ? e : String(e))
    const message = ((context ? context + ': ' : '') + raw).slice(0, 500)
    const path = cleanPath(location.pathname)
    const sig = `${message}|${path}`
    if (seen.has(sig)) return
    seen.add(sig)
    sent++

    const record = {
      message,
      stack: err?.stack?.slice(0, 2000),
      path, // pathname only — never location.hash / search
      mode: mode(),
      app: APP,
      userAgent: navigator.userAgent.slice(0, 300),
    }

    // In development, errors already show in the console — don't write to the live table.
    if (!import.meta.env.PROD) {
      console.debug('[errorLog] would report →', record)
      return
    }

    void fetch(ENDPOINT, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        apikey: SUPABASE_PUBLISHABLE_KEY,
        Authorization: `Bearer ${SUPABASE_PUBLISHABLE_KEY}`,
      },
      body: JSON.stringify(record),
      keepalive: true, // let it finish even as the page unloads
    }).catch(() => { /* logging never surfaces its own failure */ })
  } catch { /* never let logging break the app */ }
}

let started = false
export function startErrorLog(): void {
  if (started) return
  started = true
  window.addEventListener('error', (ev) => reportError(ev.error ?? ev.message, 'window.error'))
  window.addEventListener('unhandledrejection', (ev) => reportError(ev.reason, 'unhandledrejection'))
}
