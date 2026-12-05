import { actAs, actNow, api, expect, ONBOARDED, onboardedCreator, seed, sidebar, test, type Role, type Seed } from './fixtures'

// What each role sees and can open (src/lib/permissions.ts, src/components/layout/sidebar.tsx, src/router.tsx), and
// which influencers each list shows them (scoping in src/backend). One fresh workspace per test.

const NAV: Record<Role, string[]> = {
  admin: ['Dashboard', 'Influencers', 'Unassigned Pool', 'Possible duplicates', 'Pipeline', 'Team activity', 'Calls & Follow-ups', 'Welcome Kits', 'Documents', 'Rejected', 'Settings'],
  manager: ['Dashboard', 'Influencers', 'Unassigned Pool', 'Possible duplicates', 'Pipeline', 'Team activity', 'Calls & Follow-ups', 'Welcome Kits', 'Documents', 'Rejected'],
  executive: ['Dashboard', 'Influencers', 'Pipeline', 'Calls & Follow-ups', 'Welcome Kits', 'Documents', 'Rejected'],
  brand_specialist: ['Dashboard', 'Influencers', 'Onboarded'],
}
const ALL_LINKS = [...new Set(Object.values(NAV).flat())].filter((l) => l !== 'Onboarded')
const DENIED = 'You don’t have access to this page'
const creator = (handle: string) => `Creator ${handle}`

let data: Seed

async function as(page: import('@playwright/test').Page, role: Role, path = '/') {
  await actAs(page, data.ids[role])
  await page.goto(path)
  // The shell renders once the acting member is loaded.
  await expect(page.getByRole('link', { name: 'Dashboard' })).toBeVisible()
}

test.beforeEach(async ({ page }) => {
  data = await seed(page)
})

for (const role of Object.keys(NAV) as Role[]) {
  test(`${role}: the sidebar shows exactly this role's pages`, async ({ page }) => {
    await as(page, role)
    const nav = sidebar(page)
    for (const label of NAV[role]) await expect(nav.getByRole('link', { name: new RegExp(`^${label}`) }).first()).toBeVisible()
    for (const label of ALL_LINKS.filter((l) => !NAV[role].includes(l))) {
      await expect(nav.getByRole('link', { name: new RegExp(`^${label}`) })).toHaveCount(0)
    }
  })
}

test('admin: Settings, every active influencer, and the Rejected tab with its Excel download', async ({ page }) => {
  await as(page, 'admin', '/settings')
  await expect(page.getByText('Instagram integration')).toBeVisible()
  await expect(page.getByRole('tab', { name: 'Team' })).toBeVisible()

  await page.goto('/influencers')
  await expect(page.getByText(creator(data.influencers.mine)).first()).toBeVisible()
  await expect(page.getByText(creator(data.influencers.other)).first()).toBeVisible()
  // Rejected influencers live in the Rejected tab only.
  await expect(page.getByText(creator(data.influencers.rejected))).toHaveCount(0)

  await page.goto('/rejected')
  await expect(page.getByRole('link', { name: creator(data.influencers.rejected) })).toBeVisible()
  await expect(page.getByRole('link', { name: `@${data.influencers.rejected}` })).toBeVisible()
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Download Excel' }).click()])
  expect(download.suggestedFilename()).toMatch(/^rejected-influencers-\d{4}-\d{2}-\d{2}\.xlsx$/)
  // Read the file before the context closes (an unfinished download can crash Edge's next context).
  expect((await download.path()).length).toBeGreaterThan(0)
})

test('manager: sees everyone’s influencers, but not Settings', async ({ page }) => {
  await as(page, 'manager', '/influencers')
  await expect(page.getByText(creator(data.influencers.mine)).first()).toBeVisible()
  await expect(page.getByText(creator(data.influencers.other)).first()).toBeVisible()
  await page.goto('/settings')
  await expect(page.getByText(DENIED)).toBeVisible()
})

test('executive: only their own influencers and rejected ones; no pool, Settings or duplicates', async ({ page }) => {
  await as(page, 'executive', '/influencers')
  await expect(page.getByText(creator(data.influencers.mine)).first()).toBeVisible()
  await expect(page.getByText(creator(data.influencers.other))).toHaveCount(0)

  await page.goto('/rejected')
  await expect(page.getByRole('link', { name: creator(data.influencers.rejected) })).toBeVisible()

  for (const path of ['/pool', '/settings', '/duplicates']) {
    await page.goto(path)
    await expect(page.getByText(DENIED)).toBeVisible()
  }
})

test('brand specialist: onboarded creators only; no pool, rejected, pipeline or settings', async ({ page }) => {
  await as(page, 'brand_specialist', '/influencers')
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  for (const handle of Object.values(data.influencers)) await expect(page.getByText(creator(handle))).toHaveCount(0)
  for (const path of ['/pool', '/rejected', '/pipeline', '/settings']) {
    await page.goto(path)
    await expect(page.getByText(DENIED)).toBeVisible()
  }
})

const influencerId = async (page: import('@playwright/test').Page, handle: string) =>
  (await api<{ items: { id: string }[] }>(page, 'GET', `/influencers?q=${handle}`)).body.items[0]!.id

test('admin: the pipeline is visible but read-only; no calls, stage changes, bulk stage moves or Welcome Kit actions', async ({ page }) => {
  const id = await influencerId(page, data.influencers.mine)

  // Admin: cards are shown, none can be picked up; the profile shows the stage as a label with no menu.
  await as(page, 'admin', '/pipeline')
  const card = page.getByRole('group', { name: creator(data.influencers.mine) })
  await expect(card).toBeVisible()
  await expect(card).toHaveAttribute('aria-disabled', 'true')
  await page.goto(`/influencers/${id}`)
  await expect(page.getByLabel('Stage: Data Gathered')).toBeVisible()
  await expect(page.getByRole('button', { name: /Stage: .*Change stage/ })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Log call' })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Create Welcome Kit' })).toHaveCount(0)
  await page.goto('/influencers')
  await page.getByRole('checkbox', { name: `Select ${creator(data.influencers.mine)}` }).click()
  await expect(page.getByText('1 selected')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Change stage' })).toHaveCount(0)
  await page.goto('/packages')
  await expect(page.getByRole('heading', { name: 'Welcome Kits' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Create Welcome Kit' })).toHaveCount(0)
  // The server says no as well.
  const refused = [
    await api(page, 'POST', `/influencers/${id}/stage`, { to: 'on_hold' }),
    await api(page, 'POST', `/influencers/${id}/calls`, { outcome: 'interested' }),
    await api(page, 'POST', '/influencers/bulk', { ids: [id], action: 'change_stage', value: 'on_hold' }),
  ]
  expect(refused.map((r) => r.status)).toEqual([403, 403, 403])

  // A manager can do all of it.
  await as(page, 'manager', '/pipeline')
  await expect(page.getByRole('group', { name: creator(data.influencers.mine) })).toHaveAttribute('aria-disabled', 'false')
  await page.goto(`/influencers/${id}`)
  await expect(page.getByRole('button', { name: /Stage: Data Gathered/ })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Log call' })).toBeVisible()
  await page.goto('/packages')
  await expect(page.getByRole('button', { name: 'Create Welcome Kit' }).first()).toBeVisible()
})

for (const role of ['admin', 'manager'] as const) {
  test(`${role}: Team activity lists every member, opens one, and takes a period`, async ({ page }) => {
    // The executive logs a call on their own creator.
    const id = await influencerId(page, data.influencers.mine)
    await actNow(page, data.ids.executive)
    expect((await api(page, 'POST', `/influencers/${id}/calls`, { outcome: 'interested' })).status).toBe(201)

    await as(page, role, '/team-activity')
    await expect(page.getByRole('heading', { name: 'Team activity' })).toBeVisible()
    const table = page.getByRole('table', { name: 'All members' })
    const exec = () => table.getByRole('row', { name: /E2E executive/ })
    await expect(exec()).toBeVisible()
    await expect(table.getByRole('row', { name: /E2E manager/ })).toBeVisible()
    // Executives and managers only: not the admin, not the brand specialist.
    await expect(table.getByText('E2E brand_specialist')).toHaveCount(0)
    // The executive's row: 2 creators (one rejected after a call), 2 calls today.
    await expect(exec().getByRole('cell').nth(1)).toHaveText('2')
    await expect(exec().getByRole('cell').nth(2)).toHaveText('2')

    // Picking a row opens that member: counts, creators by stage, calls by outcome and recent activity.
    await exec().click()
    await expect(page.getByTestId('member-view')).toBeVisible()
    await expect(page.getByTestId('stat-calls-logged')).toContainText('2')
    await expect(page.getByText('Calls by outcome')).toBeVisible()
    await expect(page.getByRole('list', { name: 'Recent activity' }).getByText(creator(data.influencers.mine)).first()).toBeVisible()
    await page.getByRole('button', { name: 'All members' }).first().click()
    await expect(table).toBeVisible()

    // Periods: this week and this month include today; custom dates in the past show nothing.
    await page.getByRole('button', { name: 'This week' }).click()
    await expect(page.getByRole('button', { name: 'This week' })).toHaveAttribute('aria-pressed', 'true')
    await expect(exec().getByRole('cell').nth(2)).toHaveText('2')
    await page.getByRole('button', { name: 'This month' }).click()
    await expect(exec().getByRole('cell').nth(2)).toHaveText('2')
    await page.getByRole('button', { name: 'Custom dates' }).click()
    await page.getByLabel('From', { exact: true }).fill('01/01/2020')
    await page.getByLabel('To', { exact: true }).fill('05/01/2020')
    await page.getByRole('button', { name: 'Apply' }).click()
    await expect(page.getByText('01/01/2020 – 05/01/2020').first()).toBeVisible()
    await expect(exec().getByRole('cell').nth(2)).toHaveText('0')
    // The creators owned are as of now, whatever the period.
    await expect(exec().getByRole('cell').nth(1)).toHaveText('2')
    // A start after the end is explained, not applied.
    await page.getByLabel('From', { exact: true }).fill('10/01/2020')
    await page.getByRole('button', { name: 'Apply' }).click()
    await expect(page.getByText('The start date is after the end date')).toBeVisible()
  })
}

test('executive: no Team activity page', async ({ page }) => {
  await as(page, 'executive', '/team-activity')
  await expect(page.getByText(DENIED)).toBeVisible()
  expect((await api(page, 'GET', '/team-activity')).status).toBe(403)
})

test('brand specialist: the rate card comes first on the profile; no phone or email anywhere', async ({ page }) => {
  const id = await onboardedCreator(page, data)

  // The manager still sees the contact details.
  await as(page, 'manager', `/influencers/${id}`)
  await expect(page.getByText(ONBOARDED.email).first()).toBeVisible()

  await as(page, 'brand_specialist', `/influencers/${id}`)
  const hero = page.getByTestId('rate-card-hero')
  await expect(hero).toBeVisible()
  await expect(hero.getByText('Per reel')).toBeVisible()
  await expect(hero.getByText('₹12,000')).toBeVisible()
  await expect(hero.getByText('Per post')).toBeVisible()
  await expect(hero.getByText('₹8,000')).toBeVisible()
  await expect(hero.getByText('Per story')).toBeVisible()
  await expect(hero.getByText('Complimentary')).toBeVisible()
  await expect(hero.getByText('1 story free with every reel')).toBeVisible()
  // First on the page, then the creator's details, then the accounts.
  const top = async (locator: import('@playwright/test').Locator) => (await locator.boundingBox())!.y
  const details = page.getByText('Category', { exact: true }).first()
  const accounts = page.getByRole('heading', { name: 'Social accounts' })
  expect(await top(hero)).toBeLessThan(await top(details))
  expect(await top(details)).toBeLessThan(await top(accounts))
  // No phone or email.
  await expect(page.getByText(ONBOARDED.email)).toHaveCount(0)
  await expect(page.getByText(ONBOARDED.phone)).toHaveCount(0)
  await expect(page.getByText('Phone', { exact: true })).toHaveCount(0)
  await expect(page.getByText('Email', { exact: true })).toHaveCount(0)
  // The API gives them nothing either, and searching for them finds nobody.
  const detail = await api<{ phone: string | null; email: string | null }>(page, 'GET', `/influencers/${id}`)
  expect(detail.body).toMatchObject({ phone: null, email: null })
  const listed = await api<{ items: { phone: string | null; email: string | null }[] }>(page, 'GET', '/influencers')
  expect(listed.body.items.every((i) => i.phone === null && i.email === null)).toBe(true)
  expect((await api<{ total: number }>(page, 'GET', `/influencers?q=${encodeURIComponent(ONBOARDED.email)}`)).body.total).toBe(0)
  expect((await api<{ total: number }>(page, 'GET', `/influencers?q=${encodeURIComponent(ONBOARDED.phone.slice(-8))}`)).body.total).toBe(0)
})

test('Onboarded list: Per reel, Per post and Per story columns, sortable, with "up to" filters', async ({ page }) => {
  await onboardedCreator(page, data)

  for (const role of ['brand_specialist', 'manager', 'admin'] as const) {
    await as(page, role, '/onboarded/instagram')
    const table = page.getByRole('table')
    const header = (name: string) => table.getByRole('columnheader', { name: new RegExp(name) })
    await expect(header('Per reel')).toBeVisible()
    await expect(header('Per post')).toBeVisible()
    await expect(header('Per story')).toBeVisible()
    // ₹ format; a rate not on file shows a dash.
    const row = table.getByRole('row', { name: new RegExp(ONBOARDED.handle) })
    await expect(row.getByText('₹12,000')).toBeVisible()
    await expect(row.getByText('₹8,000')).toBeVisible()
    // Sortable: clicking the header sorts by that rate.
    await header('Per reel').getByRole('button').click()
    await expect(page).toHaveURL(/sort=-per_reel/)
    // The "up to" filters sit behind Filters; 10,000 hides this creator (12,000), 12,000 keeps them.
    await page.getByRole('button', { name: 'Filters' }).click()
    await page.getByRole('button', { name: /^Per reel up to/ }).click()
    await page.getByLabel('Per reel up to (₹)').fill('10000')
    await page.getByRole('button', { name: 'Apply' }).click()
    await expect(page).toHaveURL(/per_reel_max=10000/)
    await expect(page.getByText('No onboarded creators match these filters')).toBeVisible()
    await page.getByRole('button', { name: /^Per reel up to/ }).click()
    await page.getByLabel('Per reel up to (₹)').fill('12000')
    await page.getByRole('button', { name: 'Apply' }).click()
    await expect(table.getByRole('row', { name: new RegExp(ONBOARDED.handle) })).toBeVisible()
    await expect(page.getByRole('button', { name: /^Per post up to/ })).toBeVisible()
    await expect(page.getByRole('button', { name: /^Per story up to/ })).toBeVisible()
    if (role === 'brand_specialist') {
      // Phone and email are not columns for them.
      await expect(header('Phone')).toHaveCount(0)
      await expect(header('Email')).toHaveCount(0)
    }
  }
})
