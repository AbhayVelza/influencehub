import { actNow, api, expect, seed, test } from './fixtures'

// Moving Contacted → Onboarded asks for the rate card as the last step (src/features/influencers/stage-mover.tsx),
// after the agreement and the insights summary; the profile shows it afterwards.

const PDF = Buffer.from('%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n')
const file = (name: string) => ({ name, mimeType: 'application/pdf', buffer: PDF })

test('Contacted → Onboarded: agreement, insights, then the rate card (at least one rate)', async ({ page }) => {
  const data = await seed(page)
  const categories = await api<{ items: { name: string }[] }>(page, 'GET', '/categories')
  const created = await api<{ id: string }>(page, 'POST', '/influencers', {
    name: 'Creator e2e_rate',
    category: categories.body.items[0]!.name,
    assigned_to: data.ids.manager,
    accounts: [{ platform: 'instagram', handle: 'e2e_rate' }],
  })
  const id = created.body.id
  // Admins oversee only (no calls, no stage moves): the manager does this part.
  await actNow(page, data.ids.manager)
  // An interested call allows the move to Contacted.
  expect((await api(page, 'POST', `/influencers/${id}/calls`, { outcome: 'interested' })).status).toBe(201)
  expect((await api(page, 'POST', `/influencers/${id}/stage`, { to: 'contacted' })).status).toBe(200)

  await page.goto(`/influencers/${id}`)
  await page.getByRole('button', { name: /Stage: Contacted/ }).click()
  await page.getByRole('menuitem', { name: /^Onboarded/ }).click()

  // Step 1 of 3: the agreement.
  await expect(page.getByRole('heading', { name: 'Upload agreement' })).toBeVisible()
  await expect(page.getByText(/Step 1 of 3/)).toBeVisible()
  await page.locator('input[type=file]').setInputFiles(file('agreement.pdf'))
  await page.getByRole('button', { name: 'Upload', exact: true }).click()

  // Step 2 of 3: the insights summary.
  await expect(page.getByRole('heading', { name: 'Upload insights summary' })).toBeVisible()
  await expect(page.getByText(/Step 2 of 3/)).toBeVisible()
  await page.locator('input[type=file]').setInputFiles(file('insights.pdf'))
  await page.getByLabel('Period start').fill('01/10/2026')
  await page.getByLabel('Period end').fill('31/10/2026')
  await page.getByRole('button', { name: 'Upload', exact: true }).click()

  // Step 3 of 3: the rate card. Nothing typed: refused with the reason; the move waits for a rate.
  await expect(page.getByRole('heading', { name: 'Rate card' })).toBeVisible()
  await expect(page.getByText(/Step 3 of 3/)).toBeVisible()
  await expect(page.getByPlaceholder('Per reel (₹)')).toBeVisible()
  await expect(page.getByPlaceholder('Per post (₹)')).toBeVisible()
  await expect(page.getByPlaceholder('Per story (₹)')).toBeVisible()
  await page.getByPlaceholder('What’s complimentary with this rate').fill('1 story free with every reel')
  await page.getByRole('button', { name: 'Save rate card' }).click()
  await expect(page.getByRole('alert')).toContainText('at least one rate')
  expect((await api<{ stage: string }>(page, 'GET', `/influencers/${id}`)).body.stage).toBe('contacted')

  await page.getByPlaceholder('Per reel (₹)').fill('12000')
  await page.getByRole('button', { name: 'Save rate card' }).click()
  await expect(page.getByRole('button', { name: /Stage: Onboarded/ })).toBeVisible()

  // The profile shows the card.
  await expect(page.getByText('₹12,000')).toBeVisible()
  await expect(page.getByText('1 story free with every reel')).toBeVisible()
  const saved = await api<{ rate_card: { per_reel: number; per_post: number | null } }>(page, 'GET', `/influencers/${id}`)
  expect(saved.body.rate_card).toMatchObject({ per_reel: 12000, per_post: null })
})

test('the profile card can be edited and a bad rate is refused', async ({ page }) => {
  const data = await seed(page)
  const categories = await api<{ items: { name: string }[] }>(page, 'GET', '/categories')
  const created = await api<{ id: string }>(page, 'POST', '/influencers', {
    name: 'Creator e2e_edit',
    category: categories.body.items[0]!.name,
    assigned_to: data.ids.admin,
    accounts: [{ platform: 'instagram', handle: 'e2e_edit' }],
  })
  await page.goto(`/influencers/${created.body.id}`)
  await expect(page.getByText('No rate card yet')).toBeVisible()
  await page.getByText('Rate card', { exact: true }).locator('xpath=..').getByRole('button', { name: 'Add' }).click()
  await page.getByPlaceholder('Per post (₹)').fill('12.5')
  await page.getByRole('button', { name: 'Save rate card' }).click()
  await expect(page.getByText('Enter whole rupees')).toBeVisible()
  await page.getByPlaceholder('Per post (₹)').fill('₹8,000')
  await page.getByRole('button', { name: 'Save rate card' }).click()
  await expect(page.getByText('₹8,000')).toBeVisible()
})
