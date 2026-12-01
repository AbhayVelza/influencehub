import { timingSafeEqual } from 'node:crypto'

/**
 * Only Vercel may call the API: Vercel's /api route sets the `x-origin-secret` header from its ORIGIN_SECRET
 * (vercel.json, `transforms`), and the server refuses API requests whose header doesn't match its own ORIGIN_SECRET.
 * With no ORIGIN_SECRET set (local development, tests) every request is allowed. /health stays open.
 */
export const ORIGIN_HEADER = 'x-origin-secret'

export function originAllowed(secret: string | undefined, header: string | undefined): boolean {
  const expected = Buffer.from(secret?.trim() ?? '')
  if (expected.length === 0) return true
  const actual = Buffer.from(header ?? '')
  return actual.length === expected.length && timingSafeEqual(actual, expected)
}
