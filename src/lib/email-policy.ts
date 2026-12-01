/** Email-domain allowlist for team members. Off (null) in prototype mode; the API server turns it on (server/main.ts). */
let allowed: string[] | null = null

export const DEFAULT_ALLOWED_EMAIL_DOMAINS = 'velzaglobal.com,velzaglobal.in,velzaglobal.ph'

/** Comma-separated domains, e.g. "velzaglobal.com,velzaglobal.in". Empty/undefined turns the restriction off. */
export function setAllowedEmailDomains(list: string | undefined) {
  const domains = (list ?? '').split(',').map((d) => d.trim().toLowerCase().replace(/^@/, '')).filter(Boolean)
  allowed = domains.length ? domains : null
}

export const emailDomainAllowed = (email: string) => {
  if (!allowed) return true
  const e = email.trim().toLowerCase()
  const at = e.lastIndexOf('@')
  return at > 0 && allowed.includes(e.slice(at + 1))
}

export const allowedEmailDomainsText = () => (allowed ?? []).map((d) => `@${d}`).join(', ')
