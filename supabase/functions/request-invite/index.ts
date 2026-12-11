// Supabase Edge Function: someone joins the waiting list on the welcome page.
//
// Saves them in `invite_requests`, then (when RESEND_API_KEY is set) emails
// Maria about it and sends the person a short confirmation. Without the key it only saves,
// so the form keeps working before email is set up.
//
// Secrets (Supabase dashboard → Edge Functions → Secrets):
//   RESEND_API_KEY     required for email
//   INVITE_FROM        optional, default "Working Artist <hello@workingartist.app>" (domain must be verified in Resend)
//   INVITE_NOTIFY_TO   optional, where new requests are announced
// SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are provided automatically.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } })

const DISCIPLINES = ['Music', 'Painting', 'Fine art', 'Illustration', 'Writing', 'Film', 'Photography', 'Other']
const esc = (s: string) => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!))

async function send(key: string, mail: { from: string; to: string; subject: string; text: string; html: string; reply_to?: string }) {
  const r = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(mail),
  })
  if (!r.ok) console.error('resend', r.status, await r.text())
  return r.ok
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  if (req.method !== 'POST') return json({ error: 'Method not allowed.' }, 405)

  try {
    const body = await req.json().catch(() => ({}))
    const email = String(body.email ?? '').trim()
    const discipline = String(body.discipline ?? '')
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || email.length > 254) return json({ error: 'Please enter your email address.' }, 400)
    if (!DISCIPLINES.includes(discipline)) return json({ error: 'Please choose what you make.' }, 400)

    const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
    const { error } = await admin.from('invite_requests').insert({ email, discipline })
    if (error?.code === '23505') return json({ status: 'already' })
    if (error) return json({ error: 'Something went wrong. Please try again.' }, 500)

    const key = Deno.env.get('RESEND_API_KEY')
    if (!key) return json({ status: 'saved', mailed: false })

    const from = Deno.env.get('INVITE_FROM') ?? 'Working Artist <hello@workingartist.app>'
    const notifyTo = Deno.env.get('INVITE_NOTIFY_TO') ?? 'maria@studiomariawalnut.com'
    const { count } = await admin.from('invite_requests').select('id', { count: 'exact', head: true })

    const notified = await send(key, {
      from, to: notifyTo, reply_to: email,
      subject: `New sign-up: ${discipline}`,
      text: `New waiting-list sign-up.\n\nWho: ${email}\nMakes: ${discipline}\n\nThat makes ${count ?? '?'} on the list so far.\n\nJust reply to this email to answer them directly.`,
      html: `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"></head><body style="margin:0;padding:0;background:#F3F3F1;-webkit-font-smoothing:antialiased"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0;padding:0;background:#F3F3F1"><tr><td align="center" style="padding:44px 16px"><table role="presentation" width="520" cellpadding="0" cellspacing="0" style="width:520px;max-width:100%;background:#FFFFFF;border-radius:20px;overflow:hidden;box-shadow:0 1px 4px rgba(0,0,0,0.07)"><tr><td style="height:6px;background:#F5E642;line-height:6px;font-size:6px">&nbsp;</td></tr><tr><td style="padding:42px 48px 0"><div style="font-family:Helvetica,Arial,sans-serif;font-size:11px;font-weight:bold;letter-spacing:0.18em;text-transform:uppercase;color:#A0A0A0">Waiting list</div><h1 style="margin:10px 0 0;font-family:Georgia,'Times New Roman',serif;font-weight:400;font-size:34px;line-height:1.08;color:#111111">New sign-up.</h1></td></tr><tr><td style="padding:26px 48px 0"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#FAFAF8;border:1px solid #EFEFEC;border-radius:14px"><tr><td style="padding:22px 24px"><div style="font-family:Helvetica,Arial,sans-serif;font-size:11px;font-weight:bold;letter-spacing:0.14em;text-transform:uppercase;color:#A0A0A0">Who</div><div style="margin-top:6px"><a href="mailto:${esc(email)}" style="font-family:Helvetica,Arial,sans-serif;font-size:20px;font-weight:bold;color:#111111;text-decoration:none">${esc(email)}</a></div><div style="margin-top:18px;font-family:Helvetica,Arial,sans-serif;font-size:11px;font-weight:bold;letter-spacing:0.14em;text-transform:uppercase;color:#A0A0A0">Makes</div><div style="margin-top:8px"><span style="display:inline-block;background:#F5E642;color:#111111;font-family:Helvetica,Arial,sans-serif;font-size:13px;font-weight:bold;padding:6px 14px;border-radius:999px">${esc(discipline)}</span></div></td></tr></table></td></tr><tr><td style="padding:22px 48px 0;font-family:Georgia,'Times New Roman',serif;font-size:17px;color:#434343">That makes <strong style="font-weight:700;color:#111111">${count ?? '?'}</strong> on the list so far.</td></tr><tr><td style="padding:18px 48px 0;font-family:Helvetica,Arial,sans-serif;font-size:13px;line-height:1.55;color:#8A8A8A">Just reply to this email to answer them directly.</td></tr><tr><td style="padding:36px 48px 0"><div style="height:1px;background:#ECECEC;line-height:1px;font-size:1px">&nbsp;</div></td></tr><tr><td style="padding:20px 48px 42px;font-family:Georgia,'Times New Roman',serif;font-size:14px;color:#9A9A9A">Working Artist — a Studio Nozes project</td></tr></table></td></tr></table></body></html>`,
    })

    // A burst of sign-ups is more likely abuse than artists: hold the confirmation mails then.
    const since = new Date(Date.now() - 3600e3).toISOString()
    const { count: lastHour } = await admin.from('invite_requests').select('id', { count: 'exact', head: true }).gte('created_at', since)
    const thanked = (lastHour ?? 0) <= 20 && await send(key, {
      from, to: email,
      subject: 'You’re on the Working Artist waiting list',
      text: `You’re on the list.\n\nThank you for joining the Working Artist waiting list. It’s still being made, together with a small group of artists — and we’ll write to you the moment it opens.\n\nIn the meantime, you’re welcome to wander through the sample studios: https://www.workingartist.app/welcome#demos\n\nWorking Artist — a Studio Nozes project`,
      html: `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"></head><body style="margin:0;padding:0;background:#F3F3F1;-webkit-font-smoothing:antialiased"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0;padding:0;background:#F3F3F1"><tr><td align="center" style="padding:44px 16px"><table role="presentation" width="560" cellpadding="0" cellspacing="0" style="width:560px;max-width:100%;background:#FFFFFF;border-radius:20px;overflow:hidden;box-shadow:0 1px 4px rgba(0,0,0,0.07)"><tr><td style="height:6px;background:#F5E642;line-height:6px;font-size:6px">&nbsp;</td></tr><tr><td style="padding:46px 52px 0"><div style="font-family:Georgia,'Times New Roman',serif;font-size:21px;color:#111111">Working Artist</div></td></tr><tr><td style="padding:34px 52px 0"><h1 style="margin:0;font-family:Georgia,'Times New Roman',serif;font-weight:400;font-size:42px;line-height:1.06;color:#111111">You’re on the <span style="background:#F5E642;padding:0 7px">list.</span></h1></td></tr><tr><td style="padding:28px 52px 0;font-family:Helvetica,Arial,sans-serif;font-size:16px;line-height:1.65;color:#434343"><p style="margin:0 0 18px">Thank you for joining the Working Artist waiting list.</p><p style="margin:0 0 18px">It’s still being made, together with a small group of artists — and we’ll write to you the moment it opens.</p><p style="margin:0">In the meantime, you’re welcome to wander through the sample studios and see how it works.</p></td></tr><tr><td style="padding:36px 52px 0"><table role="presentation" cellpadding="0" cellspacing="0"><tr><td style="border-radius:999px;background:#111111"><a href="https://www.workingartist.app/welcome#demos" style="display:inline-block;padding:17px 34px;font-family:Helvetica,Arial,sans-serif;font-size:12px;font-weight:bold;letter-spacing:0.13em;text-transform:uppercase;color:#FFFFFF;text-decoration:none">Explore a sample studio</a></td></tr></table></td></tr><tr><td style="padding:44px 52px 0"><div style="height:1px;background:#ECECEC;line-height:1px;font-size:1px">&nbsp;</div></td></tr><tr><td style="padding:22px 52px 46px;font-family:Georgia,'Times New Roman',serif;font-size:15px;color:#9A9A9A">Working Artist — a Studio Nozes project</td></tr></table><table role="presentation" width="560" cellpadding="0" cellspacing="0" style="width:560px;max-width:100%"><tr><td style="padding:20px 52px;font-family:Helvetica,Arial,sans-serif;font-size:12px;line-height:1.5;color:#A9A9A9;text-align:center">You received this because you joined the waiting list at workingartist.app</td></tr></table></td></tr></table></body></html>`,
    })

    return json({ status: 'saved', mailed: notified, thanked })
  } catch (e) {
    return json({ error: String((e as Error)?.message ?? e) }, 500)
  }
})
