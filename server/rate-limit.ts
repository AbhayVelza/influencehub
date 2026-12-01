/**
 * A fixed one-minute window per caller address: at most `limit` API requests a minute. The whole office shares one
 * address, so the limit is set well above a busy team's use. In memory (a restart clears it), at most `maxTracked`
 * addresses, oldest dropped first.
 *
 * Returns how many seconds the caller must wait (for Retry-After), or 0 when the request may go ahead.
 */
export function createRateLimiter(limit: number, windowMs = 60_000, maxTracked = 10_000) {
  const hits = new Map<string, { count: number; start: number }>()
  return (key: string, now = Date.now()): number => {
    let entry = hits.get(key)
    if (!entry || now - entry.start >= windowMs) {
      hits.delete(key)
      entry = { count: 0, start: now }
      hits.set(key, entry)
      if (hits.size > maxTracked) hits.delete(hits.keys().next().value!)
    }
    entry.count += 1
    return entry.count > limit ? Math.max(1, Math.ceil((entry.start + windowMs - now) / 1000)) : 0
  }
}
