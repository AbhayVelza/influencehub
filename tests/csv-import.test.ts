import { describe, expect, it } from 'vitest'
import { validateImportRow } from '@/lib/csv-import'

describe('CSV import: shifted rows', () => {
  it('refuses a row whose Country holds a follower count (a cell is missing earlier in the row)', () => {
    // Contact cell missing: City went to Phone, State to City, Country to State, Followers to Country.
    const row = validateImportRow(
      { name: 'Al Niyadh Basheer', phone: 'Thiruvananthapuram', city: 'Kerala', state: 'India', country: '88.4K', instagram: 'foodencyclopediatrivandrum' },
      ['Food'],
    )
    expect(row.errors.country).toMatch(/shifted/)
  })

  it('accepts a normal row', () => {
    const row = validateImportRow(
      { name: 'Al Niyadh Basheer', phone: '971503348961', city: 'Thiruvananthapuram', state: 'Kerala', country: 'India', instagram: 'foodencyclopediatrivandrum' },
      ['Food'],
    )
    expect(row.errors).toEqual({})
  })
})
