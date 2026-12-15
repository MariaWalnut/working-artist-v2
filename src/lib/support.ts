// The address artists reach for help. Kept in one place so it's easy to change,
// and reused anywhere a "need help" line appears.
export const SUPPORT_EMAIL = 'mail@studio-nozes.com'

export function supportMailto(subject = 'Working Artist'): string {
  return `mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent(subject)}`
}
