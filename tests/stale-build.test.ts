import { describe, expect, it } from 'vitest'
import { isStaleBuildError } from '@/lib/stale-build'

describe('isStaleBuildError', () => {
  it('spots a missing screen file after a deploy (Chrome, Safari, Firefox)', () => {
    expect(isStaleBuildError(new TypeError('Failed to fetch dynamically imported module: https://x/assets/packages-page-CuIzp4bG.js'))).toBe(true)
    expect(isStaleBuildError(new TypeError('Importing a module script failed.'))).toBe(true)
    expect(isStaleBuildError(new TypeError('error loading dynamically imported module'))).toBe(true)
  })
  it('leaves other errors alone', () => {
    expect(isStaleBuildError(new Error('Cannot read properties of undefined'))).toBe(false)
  })
})
