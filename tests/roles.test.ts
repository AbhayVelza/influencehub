import { beforeEach, describe, expect, it } from 'vitest'
import { db } from '@/backend/db'
import { can } from '@/lib/permissions'
import type { CallLog } from '@/types'
import { address, addMember, ADMIN, api, influencer, logCall, move, onboard, rateCard, resetWorkspace, saveRateCard } from './harness'

beforeEach(resetWorkspace)

const PHONE = '+919876543210'
const EMAIL = 'private.person@example.com'

const kit = (influencerId: string) => ({
  influencer_id: influencerId,
  items: [{ name: 'Kit', qty: 1 }],
  address,
  status: 'sent',
  courier: 'DTDC',
  tracking_number: 'TRK1',
})

describe('admin: oversight only', () => {
  it('has no call, stage or Welcome Kit permission, and keeps the rest', () => {
    for (const permission of ['call:log', 'stage:change', 'stage:reopen', 'package:manage'] as const) {
      expect(can('admin', permission)).toBe(false)
      expect(can('manager', permission)).toBe(true)
    }
    for (const permission of ['team:manage', 'pool:view', 'influencer:reassign', 'data:import', 'data:export', 'influencer:merge', 'influencer:delete', 'document:upload', 'team:activity', 'activity:view'] as const) {
      expect(can('admin', permission)).toBe(true)
    }
    // Nobody has an override any more.
    expect(['executive', 'manager', 'admin', 'brand_specialist'].some((r) => can(r as 'admin', 'stage:override' as never))).toBe(false)
  })

  it('is refused (403) on logging calls, follow-ups and closing follow-ups', async () => {
    const id = await influencer('riya')
    expect((await logCall(id, 'interested', {}, ADMIN)).status).toBe(403)
    expect((await api('POST', `/influencers/${id}/follow-ups`, { as: ADMIN, body: { follow_up_date: new Date(Date.now() + 3_600_000).toISOString() } })).status).toBe(403)
    const call = (await logCall(id, 'call_back', { follow_up_date: new Date(Date.now() + 86_400_000).toISOString() })).body
    expect((await api('POST', `/calls/${call.id}/done`, { as: ADMIN })).status).toBe(403)
    expect(db.calls.find((c) => c.id === call.id)!.follow_up_done).toBe(false)
  })

  it('is refused (403) on every stage move: single, bulk and reopening', async () => {
    const id = await influencer('riya')
    expect((await move(id, 'on_hold', { as: ADMIN })).status).toBe(403)
    const bulk = await api('POST', '/influencers/bulk', { as: ADMIN, body: { ids: [id], action: 'change_stage', value: 'rejected' } })
    expect(bulk.status).toBe(403)
    expect(db.influencers.find((i) => i.id === id)!.stage).toBe('data_gathered')
    await move(id, 'rejected')
    expect((await move(id, 'data_gathered', { as: ADMIN })).status).toBe(403)
  })

  it('is refused (403) on creating and changing Welcome Kits, so no status change moves a stage', async () => {
    const id = await influencer('riya')
    await onboard(id)
    expect((await api('POST', '/packages', { as: ADMIN, body: kit(id) })).status).toBe(403)
    const pkg = (await api('POST', '/packages', { body: kit(id) })).body
    expect((await api('PATCH', `/packages/${pkg.id}`, { as: ADMIN, body: { status: 'delivered' } })).status).toBe(403)
    expect(db.influencers.find((i) => i.id === id)!.stage).toBe('onboarded')
    expect(db.packages.find((k) => k.id === pkg.id)!.status).toBe('sent')
  })

  it('still sees the pipeline, calls, Welcome Kits and the pool, and keeps its other powers', async () => {
    const id = await influencer('riya')
    for (const path of ['/pipeline', '/calls/follow-ups?bucket=today', '/packages', '/pool', '/dashboard/summary', '/team-activity']) {
      expect((await api('GET', path, { as: ADMIN })).status, path).toBe(200)
    }
    expect((await api('PATCH', `/influencers/${id}`, { as: ADMIN, body: { notes: 'Seen by admin' } })).status).toBe(200)
  })

  it('keeps calls and stage moves it made earlier as history', async () => {
    const id = await influencer('riya')
    const call: CallLog = { id: 'call_old', influencer_id: id, called_by: ADMIN, outcome: 'interested', notes: null, follow_up_date: null, follow_up_done: false, created_at: new Date().toISOString() }
    db.calls.push(call)
    const calls = await api('GET', `/influencers/${id}/calls`, { as: ADMIN })
    expect(calls.body.items.map((c: CallLog) => c.id)).toContain('call_old')
  })
})

describe('brand specialist: no phone or email', () => {
  async function setup() {
    const specialist = (await addMember('brand_specialist', 'Brand Person')).id
    const id = await influencer('riya', ADMIN, { phone: PHONE, email: EMAIL })
    await onboard(id)
    await saveRateCard(id)
    return { specialist, id }
  }

  it('the manager and admin do get them (the data is stored)', async () => {
    const { id } = await setup()
    const res = await api('GET', `/influencers/${id}`, { as: ADMIN })
    expect(res.body.email).toBe(EMAIL)
    expect(res.body.phone).toBeTruthy()
  })

  it('never receives them in the list, the detail, the search or the filter options', async () => {
    const { specialist, id } = await setup()
    const list = await api('GET', '/influencers', { as: specialist })
    expect(list.body.items).toHaveLength(1)
    const detail = await api('GET', `/influencers/${id}`, { as: specialist })
    expect(detail.status).toBe(200)
    expect(detail.body.phone).toBeNull()
    expect(detail.body.email).toBeNull()
    expect(detail.body.rate_card.per_reel).toBe(12000)
    const digits = (PHONE.match(/\d{6}/) ?? [''])[0]
    for (const q of [digits, 'private.person', 'example.com']) {
      expect((await api('GET', `/influencers?q=${q}`, { as: specialist })).body.total, q).toBe(0)
      const options = (await api('GET', `/influencers/filter-options?q=${q}`, { as: specialist })).body.categories
      expect(options.every((o: { count: number }) => o.count === 0), q).toBe(true)
    }
    // The same search by name still works.
    expect((await api('GET', '/influencers?q=riya', { as: specialist })).body.total).toBe(1)
    for (const res of [list, detail, await api('GET', '/influencers/filter-options', { as: specialist })]) {
      const text = JSON.stringify(res.body)
      expect(text).not.toContain(EMAIL)
      expect(text).not.toContain(PHONE.replace('+91', ''))
    }
  })

  it('never receives them from the dashboard, and cannot export', async () => {
    const { specialist } = await setup()
    const dashboard = await api('GET', '/dashboard/summary', { as: specialist })
    expect(dashboard.status).toBe(200)
    const text = JSON.stringify(dashboard.body)
    expect(text).not.toContain(EMAIL)
    expect(text).not.toContain(PHONE.replace('+91', ''))
    expect((await api('POST', '/exports/influencers', { as: specialist, body: {} })).status).toBe(403)
  })

  it('cannot change anything', async () => {
    const { specialist, id } = await setup()
    expect((await api('PATCH', `/influencers/${id}`, { as: specialist, body: { notes: 'x' } })).status).toBe(403)
    expect((await move(id, 'on_hold', { as: specialist })).status).toBe(403)
  })
})

describe('rates in the Onboarded list', () => {
  async function creator(handle: string, card: Record<string, unknown> | null) {
    const id = await influencer(handle)
    await onboard(id)
    await saveRateCard(id, card)
    return id
  }
  const ids = (res: { body: { items: { id: string }[] } }) => res.body.items.map((i) => i.id)

  it('sorts by per reel, post and story, ascending and descending, creators without a rate last', async () => {
    const a = await creator('aa', rateCard({ per_reel: 30000, per_post: 1000, per_story: 500 }))
    const b = await creator('bb', rateCard({ per_reel: 10000, per_post: 4000, per_story: null }))
    const c = await creator('cc', rateCard({ per_reel: null, per_post: 2000, per_story: 100 }))
    const none = await creator('dd', null)
    const base = '/influencers?stage=onboarded'
    // Creators with no such rate come last in either direction (their own order is not defined).
    const order = async (sort: string, first: string[], missing: string[]) => {
      const got = ids(await api('GET', `${base}&sort=${sort}`))
      expect(got.slice(0, first.length), sort).toEqual(first)
      expect(got.slice(first.length).sort(), sort).toEqual([...missing].sort())
    }
    await order('per_reel', [b, a], [c, none])
    await order('-per_reel', [a, b], [c, none])
    await order('per_post', [a, c, b], [none])
    await order('-per_post', [b, c, a], [none])
    await order('-per_story', [a, c], [b, none])
  })

  it('filters "up to": a rate on file within the ceiling, never a missing one', async () => {
    const a = await creator('aa', rateCard({ per_reel: 30000, per_post: 1000, per_story: 500 }))
    const b = await creator('bb', rateCard({ per_reel: 10000, per_post: 4000, per_story: null }))
    const c = await creator('cc', rateCard({ per_reel: null, per_post: 2000, per_story: 100 }))
    await creator('dd', null)
    const base = '/influencers?stage=onboarded&sort=name'
    expect(ids(await api('GET', `${base}&per_reel_max=10000`))).toEqual([b])
    expect(ids(await api('GET', `${base}&per_reel_max=30000`))).toEqual([a, b])
    expect(ids(await api('GET', `${base}&per_post_max=2000`))).toEqual([a, c])
    expect(ids(await api('GET', `${base}&per_story_max=500`))).toEqual([a, c])
    expect(ids(await api('GET', `${base}&per_reel_max=30000&per_post_max=1500`))).toEqual([a])
    expect(ids(await api('GET', `${base}&per_reel_max=0`))).toEqual([])
    // Filter option counts follow the rate filter too.
    const options = await api('GET', '/influencers/filter-options?stage=onboarded&per_reel_max=10000')
    expect(options.body.stages.find((s: { value: string }) => s.value === 'onboarded').count).toBe(1)
  })

  it('a brand specialist can sort and filter the same way', async () => {
    const specialist = (await addMember('brand_specialist', 'Brand Person')).id
    const a = await creator('aa', rateCard({ per_reel: 30000 }))
    const b = await creator('bb', rateCard({ per_reel: 10000 }))
    expect(ids(await api('GET', '/influencers?sort=per_reel', { as: specialist }))).toEqual([b, a])
    expect(ids(await api('GET', '/influencers?per_reel_max=10000', { as: specialist }))).toEqual([b])
  })
})

describe('team activity', () => {
  const day = (offset = 0) => new Date(Date.now() + offset * 86_400_000).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' })

  async function team() {
    const one = (await addMember('executive', 'Exec One')).id
    const two = (await addMember('executive', 'Exec Two')).id
    const boss = (await addMember('manager', 'Boss')).id
    return { one, two, boss }
  }

  it('is for admins and managers only', async () => {
    const { one, boss } = await team()
    const specialist = (await addMember('brand_specialist', 'Brand Person')).id
    expect((await api('GET', '/team-activity', { as: ADMIN })).status).toBe(200)
    expect((await api('GET', '/team-activity', { as: boss })).status).toBe(200)
    expect((await api('GET', '/team-activity', { as: one })).status).toBe(403)
    expect((await api('GET', `/team-activity/${one}/recent`, { as: one })).status).toBe(403)
    expect((await api('GET', '/team-activity', { as: specialist })).status).toBe(403)
  })

  it('counts calls (with the outcome split), moves, onboardings, kits and follow-ups per member', async () => {
    const { one, two, boss } = await team()
    const a = await influencer('aa', one)
    const b = await influencer('bb', one)
    const c = await influencer('cc', one)
    const d = await influencer('dd', two)
    const e = await influencer('ee', two)
    await logCall(a, 'interested', {}, one)
    await move(a, 'contacted', { as: one })
    await logCall(b, 'no_answer', {}, one) // moves b to On Hold
    await logCall(c, 'not_interested', {}, one) // moves c to Rejected
    await logCall(e, 'wrong_number', {}, two)
    // `d` goes through the standard steps (done by the default worker, a manager), then Exec Two sends a Welcome Kit.
    await onboard(d)
    await api('POST', '/packages', { as: two, body: kit(d) })
    // Follow-ups: one due today (still open), one overdue.
    const now = new Date().toISOString()
    const yesterday = new Date(Date.now() - 2 * 86_400_000).toISOString()
    db.calls.push(
      { id: 'call_t', influencer_id: a, called_by: one, outcome: 'call_back', notes: null, follow_up_date: now, follow_up_done: false, created_at: yesterday },
      { id: 'call_o', influencer_id: b, called_by: one, outcome: 'call_back', notes: null, follow_up_date: yesterday, follow_up_done: false, created_at: yesterday },
    )

    const res = await api('GET', `/team-activity?from=${day()}&to=${day()}`, { as: boss })
    expect(res.status).toBe(200)
    expect(res.body.from).toBe(day())
    const rows = Object.fromEntries(res.body.members.map((m: { name: string }) => [m.name, m]))
    // Executives and managers only: not the admin.
    expect(rows['Boss']).toBeDefined()
    expect(rows['Admin']).toBeUndefined()
    expect(res.body.members.every((m: { role: string }) => m.role === 'executive' || m.role === 'manager')).toBe(true)

    const one_ = rows['Exec One']
    expect(one_.owned).toBe(3)
    expect(one_.owned_by_stage.find((s: { stage: string }) => s.stage === 'contacted').count).toBe(1)
    expect(one_.owned_by_stage.find((s: { stage: string }) => s.stage === 'on_hold').count).toBe(1)
    expect(one_.owned_by_stage.find((s: { stage: string }) => s.stage === 'rejected').count).toBe(1)
    expect(one_.calls).toBe(3)
    const outcome = (row: typeof one_, name: string) => row.call_outcomes.find((o: { outcome: string }) => o.outcome === name).count
    expect(outcome(one_, 'interested')).toBe(1)
    expect(outcome(one_, 'no_answer')).toBe(1)
    expect(outcome(one_, 'not_interested')).toBe(1)
    expect(outcome(one_, 'call_back')).toBe(0)
    // contacted + on_hold + rejected moves.
    expect(one_.stage_moves).toBe(3)
    expect(one_.onboardings).toBe(0)
    expect(one_.follow_ups_today).toBe(1)
    expect(one_.follow_ups_overdue).toBe(1)
    expect(one_.kits_sent).toBe(0)

    const two_ = rows['Exec Two']
    expect(two_.owned).toBe(2)
    expect(two_.calls).toBe(1)
    expect(outcome(two_, 'wrong_number')).toBe(1)
    expect(two_.kits_sent).toBe(1)
    expect(two_.stage_moves).toBe(1) // e: wrong number moved it to On Hold

    // The onboarding moves belong to whoever made them: the default worker, not the executives.
    const worker = rows['Test Worker']
    expect(worker.onboardings).toBe(1)
    expect(worker.stage_moves).toBe(2)
    expect(two_.onboardings).toBe(0)
  })

  it('counts only inside the period', async () => {
    const { one } = await team()
    const a = await influencer('aa', one)
    await logCall(a, 'interested', {}, one)
    const past = await api('GET', `/team-activity?from=${day(-10)}&to=${day(-3)}`)
    const row = past.body.members.find((m: { user_id: string }) => m.user_id === one)
    expect(row.calls).toBe(0)
    expect(row.owned).toBe(1)
    // Defaults to today; a wider range containing today counts the call.
    const wide = await api('GET', `/team-activity?from=${day(-3)}&to=${day(1)}`)
    expect(wide.body.members.find((m: { user_id: string }) => m.user_id === one).calls).toBe(1)
    const dflt = await api('GET', '/team-activity')
    expect(dflt.body.from).toBe(day())
    expect(dflt.body.members.find((m: { user_id: string }) => m.user_id === one).calls).toBe(1)
    // A call logged yesterday (IST) is outside today but inside a two-day period.
    const call = db.calls.find((c) => c.called_by === one)!
    call.created_at = new Date(Date.now() - 86_400_000).toISOString()
    expect((await api('GET', `/team-activity?from=${day()}&to=${day()}`)).body.members.find((m: { user_id: string }) => m.user_id === one).calls).toBe(0)
    expect((await api('GET', `/team-activity?from=${day(-1)}&to=${day()}`)).body.members.find((m: { user_id: string }) => m.user_id === one).calls).toBe(1)
  })

  it('rejects bad periods', async () => {
    for (const q of ['from=2026-13-01&to=2026-13-02', 'from=nope', `from=${day()}&to=${day(-1)}`, 'from=2026-02-30&to=2026-03-01', 'from=2020-01-01&to=2026-01-01']) {
      expect((await api('GET', `/team-activity?${q}`)).status, q).toBe(422)
    }
  })

  it('lists one member’s own recent activity in the period, newest first', async () => {
    const { one, two } = await team()
    const a = await influencer('aa', one)
    await logCall(a, 'interested', {}, one)
    await move(a, 'contacted', { as: one })
    const res = await api('GET', `/team-activity/${one}/recent?from=${day()}&to=${day()}`)
    expect(res.status).toBe(200)
    const types = res.body.items.map((i: { type: string }) => i.type)
    expect(types).toEqual(['stage_changed', 'call_logged'])
    expect(res.body.items[0].influencer.name).toBe('Creator aa')
    expect((await api('GET', `/team-activity/${two}/recent?from=${day()}&to=${day()}`)).body.items).toEqual([])
    expect((await api('GET', `/team-activity/${ADMIN}/recent`)).status).toBe(404)
    expect((await api('GET', '/team-activity/usr_nobody/recent')).status).toBe(404)
  })
})
