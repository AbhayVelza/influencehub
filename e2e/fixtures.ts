import { test as base, expect, type Page } from '@playwright/test'

// Prototype mode: each test's browser context starts an empty workspace with one admin (OWNER_ID). Data is set up
// through window.__ihApi (src/main.tsx, dev only): the same in-browser API the app calls, as the acting member.

export const OWNER_ID = 'usr_owner'
const ACTING_KEY = 'influencehub-acting-as'

export type Role = 'admin' | 'manager' | 'executive' | 'brand_specialist'

export interface Seed {
  ids: Record<Role, string>
  /** Instagram handles: mine (the executive's), other (the manager's), pool (unassigned), rejected (the executive's). */
  influencers: Record<'mine' | 'other' | 'pool' | 'rejected', string>
}

export async function api<T = any>(page: Page, method: string, path: string, body?: unknown): Promise<{ status: number; body: T }> {
  await page.waitForFunction(() => typeof (window as any).__ihApi === 'function')
  return page.evaluate(([m, p, b]) => (window as any).__ihApi(m, p, b), [method, path, body] as const)
}

async function ok<T = any>(page: Page, method: string, path: string, body?: unknown): Promise<T> {
  const res = await api<T>(page, method, path, body)
  if (res.status >= 300) throw new Error(`${method} ${path}: ${res.status} ${JSON.stringify(res.body)}`)
  return res.body
}

/** Acts as `id` from the next page load on (the "Acting as" menu remembers it the same way). */
export async function actAs(page: Page, id: string) {
  await page.evaluate(([key, v]) => localStorage.setItem(key, v), [ACTING_KEY, id] as const)
}

/** Acts as `id` right away: remembers it and reloads, so the in-browser API and the app both use it. */
export async function actNow(page: Page, id: string) {
  await actAs(page, id)
  await page.goto('/')
  await page.waitForFunction(() => typeof (window as any).__ihApi === 'function')
}

/** One member per role, and influencers owned by the executive, the manager, nobody, plus a rejected one. */
export async function seed(page: Page): Promise<Seed> {
  await page.goto('/')
  const me = await ok<{ id: string }>(page, 'GET', '/me')
  const member = async (role: Role) =>
    (await ok<{ id: string }>(page, 'POST', '/team', { name: `E2E ${role}`, email: `${role}@e2e.test`, role })).id
  const ids: Record<Role, string> = {
    admin: me.id,
    manager: await member('manager'),
    executive: await member('executive'),
    brand_specialist: await member('brand_specialist'),
  }
  const categories = await ok<{ items: { name: string }[] }>(page, 'GET', '/categories')
  const category = categories.items[0]!.name
  const add = async (handle: string, owner: string | null) =>
    (
      await ok<{ id: string }>(page, 'POST', '/influencers', {
        name: `Creator ${handle}`,
        category,
        assigned_to: owner,
        accounts: [{ platform: 'instagram', handle }],
      })
    ).id
  await add('e2e_mine', ids.executive)
  await add('e2e_other', ids.manager)
  await add('e2e_pool', null)
  const rejected = await add('e2e_rejected', ids.executive)
  // Admins oversee only (no calls, no stage moves): the executive who owns it logs the call.
  await actNow(page, ids.executive)
  await ok(page, 'POST', `/influencers/${rejected}/calls`, { outcome: 'not_interested' })
  await actNow(page, ids.admin)
  return { ids, influencers: { mine: 'e2e_mine', other: 'e2e_other', pool: 'e2e_pool', rejected: 'e2e_rejected' } }
}

export const sidebar = (page: Page) => page.getByRole('navigation').first()

/** Every test fails on a console error or uncaught exception. */
export const test = base.extend<{ consoleErrors: string[] }>({
  consoleErrors: [
    async ({ page }, use) => {
      const errors: string[] = []
      page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`))
      page.on('console', (m) => {
        if (m.type() === 'error' && !m.text().startsWith('Failed to load resource')) errors.push(m.text())
      })
      await use(errors)
      expect(errors).toEqual([])
    },
    { auto: true },
  ],
})

export { expect }

const PDF = '%PDF-1.4 1 0 obj<<>>endobj trailer<<>> %%EOF'

export const ONBOARDED = { handle: 'e2e_onboarded', phone: '+919812345678', email: 'onboarded.creator@example.com' }

/**
 * An onboarded creator with a phone, an email and a rate card (Per reel 12,000, Per post 8,000): the standard steps,
 * done as the manager, then back to the admin. Returns the id.
 */
export async function onboardedCreator(page: Page, data: Seed): Promise<string> {
  await actNow(page, data.ids.manager)
  const categories = await ok<{ items: { name: string }[] }>(page, 'GET', '/categories')
  const created = await ok<{ id: string }>(page, 'POST', '/influencers', {
    name: `Creator ${ONBOARDED.handle}`,
    category: categories.items[0]!.name,
    assigned_to: data.ids.manager,
    phone: ONBOARDED.phone,
    email: ONBOARDED.email,
    accounts: [{ platform: 'instagram', handle: ONBOARDED.handle }],
  })
  const id = created.id
  await ok(page, 'POST', `/influencers/${id}/calls`, { outcome: 'interested' })
  await ok(page, 'POST', `/influencers/${id}/stage`, { to: 'contacted' })
  const docs = [
    { type: 'agreement', signed_on: '2026-11-20' },
    { type: 'insights_summary', period_start: '2026-10-01', period_end: '2026-10-31' },
  ]
  for (const doc of docs) {
    const presign = await ok<{ key: string }>(page, 'POST', '/documents/presign', {
      influencer_id: id,
      type: doc.type,
      file_name: `${doc.type}.pdf`,
      content_type: 'application/pdf',
      size: PDF.length,
    })
    // What the file upload does in prototype mode: keep the file in this browser, so the metadata can be saved.
    await page.evaluate(async ([key, text]) => {
      const { saveDocumentFile } = await import('/src/backend/index.ts')
      await saveDocumentFile(key, new Blob([text], { type: 'application/pdf' }))
    }, [presign.key, PDF] as const)
    await ok(page, 'POST', `/influencers/${id}/documents`, { key: presign.key, title: doc.type, ...doc })
  }
  await ok(page, 'PATCH', `/influencers/${id}`, {
    rate_card: { per_reel: 12000, per_post: 8000, per_story: null, complimentary: '1 story free with every reel' },
  })
  await ok(page, 'POST', `/influencers/${id}/stage`, { to: 'onboarded' })
  await actNow(page, data.ids.admin)
  return id
}
