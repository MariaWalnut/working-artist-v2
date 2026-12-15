import { createClient, type SupabaseClient } from '@supabase/supabase-js'

// Sign-in lives in the same Supabase project as v1. Studios are never sent here: they stay in the browser.
// The publishable key is the public browser key.
export const SUPABASE_REF = 'ibururqeyzgvddbtrgad'
const url = (import.meta.env.VITE_SUPABASE_URL as string | undefined) ?? `https://${SUPABASE_REF}.supabase.co`
const key = (import.meta.env.VITE_SUPABASE_KEY as string | undefined) ?? 'sb_publishable_uIEfLevKCGUUi5eQKJAseA_jmgMl3GN'
// The public browser key, also used by the error-logging endpoint.
export const SUPABASE_PUBLISHABLE_KEY = key

// Invite and password-reset emails land back here with a `type` in the address.
// Read it before the client consumes and clears the hash.
function readAuthLinkType(): string | null {
  try {
    return new URLSearchParams(location.hash.replace(/^#/, '')).get('type') ?? new URLSearchParams(location.search).get('type')
  } catch {
    return null
  }
}
export const authLinkType = readAuthLinkType()
export const needsPassword = authLinkType === 'invite' || authLinkType === 'recovery'

// Started only when signing in, signing out or changing a password. Once started, the client checks and renews
// its session by itself, and tabs renewing at the same time look like a stolen token to Supabase, which then
// cancels the session. A signed-in studio needs none of that, so it never starts the client.
let client: SupabaseClient | undefined
export const supabase = () => (client ??= createClient(url, key, { auth: { autoRefreshToken: false } }))
