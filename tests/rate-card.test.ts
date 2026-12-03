import { beforeEach, describe, expect, it } from 'vitest'
import { db } from '@/backend/db'
import { formatRupees } from '@/lib/format'
import { hasRate } from '@/lib/rate-card'
import { rateCardFormSchema, rateCardInputSchema, rateCardRequiredFormSchema } from '@/lib/schemas'
import { addMember, agreement, api, influencer, insights, logCall, move, onboard, rateCard, resetWorkspace, saveRateCard, uploadDocument } from './harness'

beforeEach(resetWorkspace)

const find = (id: string) => db.influencers.find((i) => i.id === id)!

/** Contacted, with the documents on file: only the rate card is missing. */
async function contactedWithDocuments(handle = 'riya') {
  const id = await influencer(handle)
  await logCall(id, 'interested')
  await move(id, 'contacted')
  await uploadDocument(id, agreement())
  await uploadDocument(id, insights())
  return id
}

describe('rate card schemas', () => {
  it('data layer: whole non-negative rupees, each field optional, empty text becomes null', () => {
    expect(rateCardInputSchema.parse({ per_reel: 12000 })).toEqual({ per_reel: 12000, per_post: null, per_story: null, complimentary: null })
    expect(rateCardInputSchema.parse({ per_reel: 0, complimentary: '  one story free  ' })).toMatchObject({ per_reel: 0, complimentary: 'one story free' })
    expect(rateCardInputSchema.safeParse({ per_reel: -1 }).success).toBe(false)
    expect(rateCardInputSchema.safeParse({ per_post: 10.5 }).success).toBe(false)
    expect(rateCardInputSchema.safeParse({ per_story: '500' }).success).toBe(false)
    expect(rateCardInputSchema.safeParse({ complimentary: 'x'.repeat(501) }).success).toBe(false)
  })

  it('form: typed rupees, blanks become null, junk is refused', () => {
    expect(rateCardFormSchema.parse({ per_reel: '₹12,000', per_post: ' 8000 ', per_story: '', complimentary: '' })).toEqual({
      per_reel: 12000,
      per_post: 8000,
      per_story: null,
      complimentary: null,
    })
    expect(rateCardFormSchema.safeParse({ per_reel: '12.5', per_post: '', per_story: '', complimentary: '' }).success).toBe(false)
    expect(rateCardFormSchema.safeParse({ per_reel: 'abc', per_post: '', per_story: '', complimentary: '' }).success).toBe(false)
  })

  it('the Onboarded step needs at least one rate (0 counts), the profile editor does not', () => {
    const empty = { per_reel: '', per_post: '', per_story: '', complimentary: 'free story' }
    const required = rateCardRequiredFormSchema.safeParse(empty)
    expect(required.success).toBe(false)
    expect(required.error?.issues[0]?.message).toMatch(/at least one rate/i)
    expect(rateCardFormSchema.safeParse(empty).success).toBe(true)
    expect(rateCardRequiredFormSchema.safeParse({ ...empty, per_story: '0' }).success).toBe(true)
    expect(hasRate({ per_reel: null, per_post: null, per_story: null })).toBe(false)
    expect(hasRate({ per_reel: null, per_post: 0, per_story: null })).toBe(true)
    expect(hasRate(null)).toBe(false)
  })

  it('rupees format as ₹12,000', () => {
    expect(formatRupees(12000)).toBe('₹12,000')
    expect(formatRupees(null)).toBe('—')
  })
})

describe('rate card on the influencer', () => {
  it('is saved with who and when, and returned on the record', async () => {
    const id = await influencer('riya')
    expect(find(id).rate_card).toBeNull()
    const res = await saveRateCard(id, rateCard({ per_post: null }))
    expect(res.status).toBe(200)
    expect(res.body.rate_card).toMatchObject({ per_reel: 12000, per_post: null, per_story: 3000, complimentary: '1 story free with every reel' })
    expect(res.body.rate_card.updated_by).toBeTruthy()
    expect(res.body.rate_card.updated_at).toBeTruthy()
    expect((await api('GET', `/influencers/${id}`)).body.rate_card.per_reel).toBe(12000)
  })

  it('refuses bad values and can be cleared', async () => {
    const id = await influencer('riya')
    expect((await saveRateCard(id, { per_reel: -5 })).status).toBe(422)
    expect((await saveRateCard(id, { per_reel: 1.5 })).status).toBe(422)
    expect(find(id).rate_card).toBeNull()
    await saveRateCard(id)
    expect((await saveRateCard(id, null)).status).toBe(200)
    expect(find(id).rate_card).toBeNull()
  })

  it('an executive cannot edit the card of an influencer they cannot see', async () => {
    const id = await influencer('riya')
    const exec = await addMember('executive')
    expect((await saveRateCard(id, rateCard(), exec.id)).status).toBe(404)
  })
})

describe('moving to Onboarded needs a rate card', () => {
  it('is refused without a rate and allowed with one', async () => {
    const id = await contactedWithDocuments()
    const refused = await move(id, 'onboarded')
    expect(refused.status).toBe(422)
    expect(refused.body.error.code).toBe('requirement_missing')
    // A card with only the complimentary text has no rate.
    await saveRateCard(id, { complimentary: 'free story' })
    expect((await move(id, 'onboarded')).status).toBe(422)
    await saveRateCard(id, { per_story: 500 })
    expect((await move(id, 'onboarded')).status).toBe(200)
    expect(find(id).stage).toBe('onboarded')
  })

  it('a rate of 0 counts as given', async () => {
    const id = await contactedWithDocuments()
    await saveRateCard(id, { per_reel: 0 })
    expect((await move(id, 'onboarded')).status).toBe(200)
  })

  it('bulk moves follow the same rule', async () => {
    const id = await contactedWithDocuments()
    const bulk = () => api('POST', '/influencers/bulk', { body: { ids: [id], action: 'change_stage', value: 'onboarded' } })
    await bulk()
    expect(find(id).stage).toBe('contacted')
    await saveRateCard(id)
    await bulk()
    expect(find(id).stage).toBe('onboarded')
  })

  it('an override into Onboarded may skip it (the agreement is still required)', async () => {
    const id = await influencer('riya')
    expect((await move(id, 'onboarded', { reason: 'Signed offline' })).status).toBe(422)
    await uploadDocument(id, agreement())
    expect(find(id).rate_card).toBeNull()
    expect((await move(id, 'onboarded', { reason: 'Signed offline' })).status).toBe(200)
    expect(find(id).stage).toBe('onboarded')
  })

  it('resuming from hold does not ask again', async () => {
    const id = await influencer('riya')
    await onboard(id)
    await saveRateCard(id, null)
    expect((await move(id, 'on_hold', { reason: 'Waiting' })).status).toBe(200)
    expect((await move(id, 'onboarded')).status).toBe(200)
  })
})
