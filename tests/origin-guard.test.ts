import { describe, expect, it } from 'vitest'
import { originAllowed } from '../server/origin-guard'

describe('Only Vercel may call the API', () => {
  it('allows everything when no ORIGIN_SECRET is set', () => {
    expect(originAllowed(undefined, undefined)).toBe(true)
    expect(originAllowed('  ', 'anything')).toBe(true)
  })

  it('allows only the matching header once ORIGIN_SECRET is set', () => {
    expect(originAllowed('s3cret-value', 's3cret-value')).toBe(true)
    expect(originAllowed('s3cret-value', undefined)).toBe(false)
    expect(originAllowed('s3cret-value', 's3cret-valuX')).toBe(false)
    expect(originAllowed('s3cret-value', 's3cret')).toBe(false)
    expect(originAllowed('s3cret-value', '$ORIGIN_SECRET')).toBe(false)
  })
})
