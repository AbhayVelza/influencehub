import { describe, expect, it } from 'vitest'
import { isExpiredImageUrl, markImageFailed, usableImageUrl } from '../src/lib/image-url'

const NOW = Date.parse('2026-12-05T00:00:00Z')
const hex = (ms: number) => Math.floor(ms / 1000).toString(16)
const link = (oe: string) => `https://scontent-del1-1.cdninstagram.com/v/t51/pic.jpg?stp=dst-jpg&oe=${oe}&oh=00_abc`

describe('Meta image links', () => {
  it('detects expiry from the hex oe parameter', () => {
    expect(isExpiredImageUrl(link(hex(NOW - 86_400_000)), NOW)).toBe(true)
    expect(isExpiredImageUrl(link(hex(NOW + 86_400_000)), NOW)).toBe(false)
  })

  it('leaves links without a readable oe alone', () => {
    expect(isExpiredImageUrl('https://yt3.ggpht.com/abc=s800', NOW)).toBe(false)
    expect(isExpiredImageUrl(link('zzzz'), NOW)).toBe(false)
    expect(isExpiredImageUrl('not a url', NOW)).toBe(false)
  })

  it('treats expired, missing and failed links as absent', () => {
    const fresh = link(hex(NOW + 86_400_000))
    expect(usableImageUrl(fresh, NOW)).toBe(fresh)
    expect(usableImageUrl(link(hex(NOW - 1000)), NOW)).toBeNull()
    expect(usableImageUrl(null, NOW)).toBeNull()
    markImageFailed(fresh)
    expect(usableImageUrl(fresh, NOW)).toBeNull()
  })
})
