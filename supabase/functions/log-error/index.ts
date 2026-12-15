// Supabase Edge Function: records a client-side error from the app.
//
// Writes a PII-free row to `error_logs` using the service role, so the app never needs
// permission to write to the table directly. No account id, email or studio content is stored —
// only a message, stack, sanitised path, coarse mode and the browser's user agent.
//
// verify_jwt must stay FALSE: signed-out visitors (and the welcome page) must be able to report too.
// SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are provided automatically.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } })

const cut = (v: unknown, n: number) => (typeof v === 'string' ? v.slice(0, n) : null)

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  if (req.method !== 'POST') return json({ error: 'Method not allowed.' }, 405)

  try {
    const b = await req.json().catch(() => ({}))
    const row = {
      message: cut(b.message, 500),
      stack: cut(b.stack, 2000),
      path: cut(b.path, 200),
      mode: cut(b.mode, 20),
      app: cut(b.app, 40),
      user_agent: cut(b.userAgent, 300),
    }
    if (!row.message && !row.stack) return json({ error: 'Nothing to log.' }, 400)

    const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
    const { error } = await admin.from('error_logs').insert(row)
    if (error) return json({ error: 'Could not record.' }, 500)

    return new Response(null, { status: 204, headers: cors })
  } catch (e) {
    return json({ error: String((e as Error)?.message ?? e) }, 500)
  }
})
