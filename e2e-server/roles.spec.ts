import { expect, request, test, type APIRequestContext, type Page } from '@playwright/test'
import { ACCOUNTS, type Role } from './accounts'

// Sign-in on, per role, against the real API server and PostgreSQL (playwright.server.config.ts). The admin from
// ADMIN_EMAIL adds the other three; the executive takes a creator from Data gathered to a Welcome Kit through the API
// (call, documents uploaded as real files, stage moves), and each role then checks what it sees in the app.

const API = '/api/v1'
const NAV: Record<Role, string[]> = {
  admin: ['Dashboard', 'Influencers', 'Unassigned Pool', 'Possible duplicates', 'Pipeline', 'Team activity', 'Calls & Follow-ups', 'Welcome Kits', 'Documents', 'Rejected', 'Settings'],
  manager: ['Dashboard', 'Influencers', 'Unassigned Pool', 'Possible duplicates', 'Pipeline', 'Team activity', 'Calls & Follow-ups', 'Welcome Kits', 'Documents', 'Rejected'],
  executive: ['Dashboard', 'Influencers', 'Pipeline', 'Calls & Follow-ups', 'Welcome Kits', 'Documents', 'Rejected'],
  brand_specialist: ['Dashboard', 'Influencers', 'Onboarded'],
}
const ALL_LINKS = [...new Set(Object.values(NAV).flat())].filter((l) => l !== 'Onboarded')
const CREATOR = 'Creator e2e_onboard'
const PHONE = '+919812345678'
const EMAIL = 'onboarded.creator@example.com'
const PDF = Buffer.from('%PDF-1.4\n1 0 obj << >> endobj\ntrailer << >>\n%%EOF\n')

test.describe.configure({ mode: 'serial' })

const api: Partial<Record<Role, APIRequestContext>> = {}

/** An API session signed in as `role` (its own cookie jar). */
async function session(baseURL: string, role: Role) {
  const ctx = await request.newContext({ baseURL })
  const res = await ctx.post(`${API}/auth/sign-in`, { data: { email: ACCOUNTS[role].email, password: ACCOUNTS[role].password } })
  expect(res.status(), `sign in as ${role} ${await res.text()}`).toBe(200)
  return ctx
}

async function ok(ctx: APIRequestContext, method: 'get' | 'post' | 'patch', path: string, data?: unknown) {
  const res = await ctx[method](`${API}${path}`, { data })
  expect(res.status(), `${method.toUpperCase()} ${path}: ${await res.text()}`).toBeLessThan(300)
  return res.status() === 204 ? null : res.json()
}

async function signIn(page: Page, role: Role) {
  await page.goto('/login')
  await page.getByLabel('Email').fill(ACCOUNTS[role].email)
  await page.getByLabel('Password').fill(ACCOUNTS[role].password)
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(page.getByRole('link', { name: 'Dashboard' })).toBeVisible()
}

test.beforeAll(async ({ baseURL }) => {
  api.admin = await session(baseURL!, 'admin')
  for (const role of ['manager', 'executive', 'brand_specialist'] as const) {
    const { name, email, password } = ACCOUNTS[role]
    await ok(api.admin, 'post', '/team', { name, email, role, password })
    api[role] = await session(baseURL!, role)
  }
})

test.afterAll(async () => {
  for (const ctx of Object.values(api)) await ctx?.dispose()
})

test('signed out: pages go to sign-in, and a wrong password is refused', async ({ page, baseURL }) => {
  await page.goto('/influencers')
  await expect(page).toHaveURL(/\/login\?next=%2Finfluencers/)
  await page.getByLabel('Email').fill(ACCOUNTS.executive.email)
  await page.getByLabel('Password').fill('not-the-password')
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(page.getByRole('alert')).toBeVisible()
  await expect(page.getByRole('link', { name: 'Dashboard' })).toHaveCount(0)
  const anon = await request.newContext({ baseURL })
  expect((await anon.get(`${API}/me`)).status()).toBe(401)
  await anon.dispose()
})

for (const role of Object.keys(NAV) as Role[]) {
  test(`${role}: signs in, sees exactly this role's pages, signs out`, async ({ page }) => {
    await signIn(page, role)
    const nav = page.getByRole('navigation').first()
    for (const label of NAV[role]) await expect(nav.getByRole('link', { name: new RegExp(`^${label}`) }).first()).toBeVisible()
    for (const label of ALL_LINKS.filter((l) => !NAV[role].includes(l))) {
      await expect(nav.getByRole('link', { name: new RegExp(`^${label}`) })).toHaveCount(0)
    }
    await page.getByRole('button', { name: 'Account menu' }).click()
    await page.getByRole('menuitem', { name: 'Sign out' }).click()
    await expect(page).toHaveURL(/\/login/)
    await page.goto('/')
    await expect(page).toHaveURL(/\/login/)
  })
}

test('executive: onboards a creator (call, documents, stages), sends a Welcome Kit and syncs', async ({ page }) => {
  const exec = api.executive!
  const categories = await ok(exec, 'get', '/categories')
  const inf = await ok(exec, 'post', '/influencers', {
    name: CREATOR,
    category: categories.items[0].name,
    phone: PHONE,
    email: EMAIL,
    accounts: [{ platform: 'instagram', handle: 'e2e_onboard' }],
  })
  expect(inf.assigned_to).not.toBeNull()
  await ok(exec, 'post', `/influencers/${inf.id}/calls`, { outcome: 'interested' })
  await ok(exec, 'post', `/influencers/${inf.id}/stage`, { to: 'contacted' })
  for (const doc of [
    { type: 'agreement', signed_on: '2026-11-20' },
    { type: 'insights_summary', period_start: '2026-10-01', period_end: '2026-10-31' },
  ]) {
    const presign = await ok(exec, 'post', '/documents/presign', {
      influencer_id: inf.id,
      type: doc.type,
      file_name: `${doc.type}.pdf`,
      content_type: 'application/pdf',
      size: PDF.length,
    })
    const put = await exec.put(new URL(presign.upload_url, 'http://localhost').pathname, { data: PDF, headers: { 'Content-Type': 'application/pdf' } })
    expect(put.status(), 'file upload').toBeLessThan(300)
    await ok(exec, 'post', `/influencers/${inf.id}/documents`, { key: presign.key, title: doc.type, ...doc })
  }
  await ok(exec, 'patch', `/influencers/${inf.id}`, { rate_card: { per_reel: 12000, per_post: 8000, per_story: null, complimentary: '1 story free with every reel' } })
  await ok(exec, 'post', `/influencers/${inf.id}/stage`, { to: 'onboarded' })
  await ok(exec, 'post', '/packages', {
    influencer_id: inf.id,
    items: [{ name: 'Welcome hamper', qty: 1 }],
    address: { line1: '1 MG Road', line2: null, city: 'Pune', state: 'Maharashtra', postal_code: '411001', country: 'India' },
  })
  // Sync now on an own account starts a job (no platform keys here, so the job fails and keeps the old data).
  expect((await exec.post(`${API}/accounts/${inf.accounts[0].id}/sync`)).status()).toBe(202)

  await signIn(page, 'executive')
  const nav = page.getByRole('navigation').first()
  await nav.getByRole('link', { name: /^Welcome Kits/ }).click()
  await expect(page.getByText(CREATOR).first()).toBeVisible()
  await nav.getByRole('link', { name: /^Documents/ }).click()
  await expect(page.getByText(CREATOR).first()).toBeVisible()
})

test('brand specialist: sees the onboarded creator, rate card first, no phone or email; no pool, no team', async ({ page }) => {
  const brand = api.brand_specialist!
  expect((await brand.get(`${API}/pool`)).status()).toBe(403)
  expect((await brand.post(`${API}/team`, { data: { name: 'x', email: 'x@e2e.test', role: 'admin', password: 'e2e-x-pass-12' } })).status()).toBe(403)
  // The API strips phone and email from the list, the detail and the search.
  const list = await ok(brand, 'get', '/influencers')
  expect(list.items.length).toBeGreaterThan(0)
  expect(list.items.every((i: { phone: unknown; email: unknown }) => i.phone === null && i.email === null)).toBe(true)
  const detail = await ok(brand, 'get', `/influencers/${list.items[0].id}`)
  expect(detail).toMatchObject({ phone: null, email: null })
  expect((await ok(brand, 'get', `/influencers?q=${encodeURIComponent(EMAIL)}`)).total).toBe(0)
  expect((await ok(brand, 'get', `/influencers?q=${encodeURIComponent(PHONE.slice(-8))}`)).total).toBe(0)
  expect(JSON.stringify(await ok(brand, 'get', '/dashboard/summary'))).not.toContain(EMAIL)
  // Managers still get them.
  expect((await ok(api.manager!, 'get', `/influencers/${list.items[0].id}`)).email).toBe(EMAIL)

  await signIn(page, 'brand_specialist')
  await page.getByRole('navigation').first().getByRole('link', { name: /^Onboarded/ }).click()
  await page.goto('/onboarded/instagram') // the Onboarded page shows platform tiles; the list is per platform
  await expect(page.getByText(CREATOR).first()).toBeVisible()
  // Rates are columns here (₹ format); phone and email are not.
  const table = page.getByRole('table')
  await expect(table.getByRole('columnheader', { name: /Per reel/ })).toBeVisible()
  await expect(table.getByRole('columnheader', { name: /Per post/ })).toBeVisible()
  await expect(table.getByRole('columnheader', { name: /Per story/ })).toBeVisible()
  await expect(table.getByText('₹12,000')).toBeVisible()
  await expect(table.getByRole('columnheader', { name: /Phone|Email/ })).toHaveCount(0)

  // The profile: the rate card first, then the details, then the accounts.
  await page.getByRole('link', { name: CREATOR }).first().click()
  const hero = page.getByTestId('rate-card-hero')
  await expect(hero.getByText('₹12,000')).toBeVisible()
  await expect(hero.getByText('₹8,000')).toBeVisible()
  await expect(hero.getByText('1 story free with every reel')).toBeVisible()
  const top = async (locator: import('@playwright/test').Locator) => (await locator.boundingBox())!.y
  expect(await top(hero)).toBeLessThan(await top(page.getByText('Category', { exact: true }).first()))
  expect(await top(page.getByText('Category', { exact: true }).first())).toBeLessThan(await top(page.getByRole('heading', { name: 'Social accounts' })))
  await expect(page.getByText(EMAIL)).toHaveCount(0)
  await expect(page.getByText(PHONE)).toHaveCount(0)
})

test('manager: sees the executive’s creator and the pool; the executive cannot open the pool', async ({ page }) => {
  expect((await api.manager!.get(`${API}/pool`)).status()).toBe(200)
  expect((await api.executive!.get(`${API}/pool`)).status()).toBe(403)
  await signIn(page, 'manager')
  await page.goto('/influencers')
  await expect(page.getByText(CREATOR).first()).toBeVisible()
})

test('admin: oversight only. Sees the pipeline and Team activity but cannot call, move stages or change Welcome Kits', async ({ page }) => {
  const admin = api.admin!
  const [inf] = (await ok(admin, 'get', `/influencers?q=e2e_onboard`)).items
  // The server refuses all of it with 403.
  const refusals = [
    await admin.post(`${API}/influencers/${inf.id}/calls`, { data: { outcome: 'interested' } }),
    await admin.post(`${API}/influencers/${inf.id}/stage`, { data: { to: 'on_hold' } }),
    await admin.post(`${API}/influencers/bulk`, { data: { ids: [inf.id], action: 'change_stage', value: 'on_hold' } }),
    await admin.post(`${API}/packages`, { data: { influencer_id: inf.id, items: [{ name: 'Kit', qty: 1 }], address: { line1: '1 MG Road', line2: null, city: 'Pune', state: 'Maharashtra', postal_code: '411001', country: 'India' } } }),
  ]
  expect(refusals.map((r) => r.status())).toEqual([403, 403, 403, 403])
  const [pkg] = (await ok(admin, 'get', `/packages?influencer_id=${inf.id}`)).items
  expect((await admin.patch(`${API}/packages/${pkg.id}`, { data: { status: 'delivered' } })).status()).toBe(403)
  expect((await ok(admin, 'get', `/influencers/${inf.id}`)).stage).toBe('onboarded')

  await signIn(page, 'admin')
  // The pipeline is visible; its cards cannot be picked up.
  await page.goto('/pipeline')
  await expect(page.getByRole('group', { name: CREATOR })).toHaveAttribute('aria-disabled', 'true')
  await page.goto(`/influencers/${inf.id}`)
  await expect(page.getByLabel('Stage: Onboarded')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Log call' })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Create Welcome Kit' })).toHaveCount(0)
  await page.goto('/packages')
  await expect(page.getByRole('button', { name: 'Create Welcome Kit' })).toHaveCount(0)

  // Team activity: every executive and manager, the executive's calls, the period.
  await page.goto('/team-activity')
  const table = page.getByRole('table', { name: 'All members' })
  const exec = table.getByRole('row', { name: new RegExp(ACCOUNTS.executive.name) })
  await expect(exec).toBeVisible()
  await expect(table.getByRole('row', { name: new RegExp(ACCOUNTS.manager.name) })).toBeVisible()
  await expect(table.getByText(ACCOUNTS.admin.name)).toHaveCount(0)
  await expect(exec.getByRole('cell').nth(2)).toHaveText('1') // one call today
  await exec.click()
  await expect(page.getByTestId('member-view')).toBeVisible()
  await expect(page.getByTestId('stat-calls-logged')).toContainText('1')
  await expect(page.getByRole('list', { name: 'Recent activity' }).getByText(CREATOR).first()).toBeVisible()
  // Managers can open it; executives and brand specialists cannot.
  expect((await api.manager!.get(`${API}/team-activity`)).status()).toBe(200)
  expect((await api.executive!.get(`${API}/team-activity`)).status()).toBe(403)
  expect((await api.brand_specialist!.get(`${API}/team-activity`)).status()).toBe(403)
})

test('admin: Team & roles lists all four members; executives cannot add members', async ({ page }) => {
  const res = await api.executive!.post(`${API}/team`, { data: { name: 'x', email: 'x@e2e.test', role: 'admin', password: 'e2e-x-pass-12' } })
  expect(res.status()).toBe(403)
  await signIn(page, 'admin')
  await page.goto('/settings')
  await page.getByRole('tab', { name: 'Team & roles' }).click()
  for (const role of Object.keys(ACCOUNTS) as Role[]) {
    await expect(page.getByText(ACCOUNTS[role].name).first()).toBeVisible()
  }
})

// Hardening: lockouts per email + address (the address comes from the rightmost X-Forwarded-For entry), password
// changes share them, and only the member who got an upload URL may PUT to it.
test('sign-in lockout is per email and address; a spoofed leftmost X-Forwarded-For does not reset it', async ({ baseURL }) => {
  const anon = await request.newContext({ baseURL })
  const { email, password } = ACCOUNTS.brand_specialist
  const attempt = (pass: string, forwarded: string) => anon.post(`${API}/auth/sign-in`, { data: { email, password: pass }, headers: { 'X-Forwarded-For': forwarded } })
  for (let i = 0; i < 5; i++) expect((await attempt('wrong-password', `203.0.113.${i}, 198.51.100.7`)).status()).toBe(401)
  // Same real address (rightmost), different spoofed leftmost entry: still locked, even with the right password.
  expect((await attempt(password, '203.0.113.99, 198.51.100.7')).status()).toBe(429)
  // Another address is not locked, so a stranger can't lock a colleague out.
  expect((await attempt(password, '198.51.100.8')).status()).toBe(200)
  await anon.dispose()
})

test('wrong current passwords on /auth/password lock out like sign-in', async ({ baseURL }) => {
  const ctx = await session(baseURL!, 'manager')
  const change = (current: string) =>
    ctx.post(`${API}/auth/password`, { data: { current_password: current, new_password: 'e2e-new-pass-123' }, headers: { 'X-Forwarded-For': '198.51.100.20' } })
  for (let i = 0; i < 5; i++) expect((await change('wrong-password')).status()).toBe(422)
  expect((await change(ACCOUNTS.manager.password)).status()).toBe(429)
  await ctx.dispose()
})

test('only the member who got the upload URL may PUT to it', async () => {
  const exec = api.executive!
  const [inf] = (await ok(exec, 'get', '/influencers')).items
  const presign = await ok(exec, 'post', '/documents/presign', {
    influencer_id: inf.id,
    type: 'agreement',
    file_name: 'a.pdf',
    content_type: 'application/pdf',
    size: PDF.length,
  })
  const path = new URL(presign.upload_url, 'http://localhost').pathname
  const other = await api.admin!.put(path, { data: PDF, headers: { 'Content-Type': 'application/pdf' } })
  expect(other.status()).toBe(403)
  expect((await other.json()).error.code).toBe('forbidden')
  expect((await exec.put(path, { data: PDF, headers: { 'Content-Type': 'application/pdf' } })).status()).toBeLessThan(300)
})

test('a removed member’s email can be reused: the new member signs in with the new password', async ({ baseURL }) => {
  const email = 'reused@e2e.test'
  const admin = api.admin!
  const first = await ok(admin, 'post', '/team', { name: 'Removed member', email, role: 'brand_specialist', password: 'old-pass-1234' })
  await ok(admin, 'patch', `/team/${first.id}`, { is_active: false })
  const removed = await admin.delete(`${API}/team/${first.id}`)
  expect(removed.status(), await removed.text()).toBe(204)
  await ok(admin, 'post', '/team', { name: 'New member', email, role: 'brand_specialist', password: 'new-pass-1234' })

  const ctx = await request.newContext({ baseURL })
  const wrong = await ctx.post(`${API}/auth/sign-in`, { data: { email, password: 'old-pass-1234' } })
  expect(wrong.status()).toBe(401)
  const right = await ctx.post(`${API}/auth/sign-in`, { data: { email, password: 'new-pass-1234' } })
  expect(right.status(), await right.text()).toBe(200)
  expect((await right.json()).name).toBe('New member')
  await ctx.dispose()
})
