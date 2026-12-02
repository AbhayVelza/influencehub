// Wrong-password lockouts and the caller's address. Pure (no database), so tests can import it.

type Entry = { count: number; until: number }

const LOCK_MS = 15 * 60 * 1000
const EMAIL_LIMIT = 5
const ADDRESS_LIMIT = 20
const MAX_TRACKED = 10_000

/**
 * Five wrong passwords for an email from one address lock that email + address pair for 15 minutes, so a stranger
 * can't lock a colleague out from elsewhere; 20 wrong passwords from one address (any emails) lock that address too,
 * so many emails can't be tried from one place. In memory (a restart clears it), at most MAX_TRACKED entries each,
 * oldest dropped first. Sign-in and password changes share the same counters.
 */
export function createLockout() {
  const pairs = new Map<string, Entry>()
  const addresses = new Map<string, Entry>()
  const pairKey = (email: string, address: string) => `${email.toLowerCase()}\n${address}`
  const locked = (map: Map<string, Entry>, key: string, limit: number) => {
    const entry = map.get(key)
    return !!entry && entry.count >= limit && entry.until > Date.now()
  }
  const record = (map: Map<string, Entry>, key: string) => {
    const entry = map.get(key)
    const count = entry && entry.until > Date.now() ? entry.count + 1 : 1
    map.delete(key)
    map.set(key, { count, until: Date.now() + LOCK_MS })
    if (map.size > MAX_TRACKED) map.delete(map.keys().next().value!)
  }
  return {
    isLocked: (email: string, address: string) => locked(pairs, pairKey(email, address), EMAIL_LIMIT) || locked(addresses, address, ADDRESS_LIMIT),
    fail(email: string, address: string) {
      record(pairs, pairKey(email, address))
      record(addresses, address)
    },
    clear: (email: string, address: string) => void pairs.delete(pairKey(email, address)),
  }
}

/**
 * The caller's address, which the per-address rate limit and lockout key on. Never the leftmost X-Forwarded-For entry:
 * the caller writes that one. With ORIGIN_SECRET set, every request came through Vercel, which overwrites
 * `x-vercel-forwarded-for` (and `x-real-ip`) with the real client address. Otherwise the rightmost X-Forwarded-For
 * entry, the hop our own proxy added. No such header: "direct".
 */
export function addressFromHeaders(header: (name: string) => string | undefined, originSecretSet = !!process.env.ORIGIN_SECRET): string {
  const last = (value: string | undefined) => value?.split(',').at(-1)?.trim() || undefined
  if (originSecretSet) {
    const vercel = last(header('x-vercel-forwarded-for')) ?? header('x-real-ip')?.trim()
    if (vercel) return vercel
  }
  return last(header('x-forwarded-for')) ?? 'direct'
}
