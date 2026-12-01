import { describe, expect, it } from 'vitest'
import { createRateLimiter } from '../server/rate-limit'

describe('API rate limit', () => {
  it('allows up to the limit in a minute, then asks the caller to wait', () => {
    const limit = createRateLimiter(3)
    const t = 1_000_000
    expect([limit('a', t), limit('a', t + 1), limit('a', t + 2)]).toEqual([0, 0, 0])
    expect(limit('a', t + 30_000)).toBe(30)
  })

  it('counts each address on its own and starts a new window after a minute', () => {
    const limit = createRateLimiter(1)
    const t = 2_000_000
    expect(limit('a', t)).toBe(0)
    expect(limit('b', t)).toBe(0)
    expect(limit('a', t + 1)).toBeGreaterThan(0)
    expect(limit('a', t + 60_000)).toBe(0)
  })

  it('forgets the oldest address when it tracks too many', () => {
    const limit = createRateLimiter(1, 60_000, 2)
    const t = 3_000_000
    limit('a', t)
    limit('b', t)
    limit('c', t)
    expect(limit('a', t + 1)).toBe(0)
  })
})
