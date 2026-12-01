// Live-stack smoke test (read-only). Checks the API server, the app on Vercel and its /api proxy, then signs in and
// reads every main screen's endpoint, then signs out. Nothing is created or changed.
//
//   npm run smoke [-- --app https://influencehub-xi.vercel.app --api https://influencehub-api-p4pp.onrender.com]
//
// The email and password are asked for in the terminal (the password is not shown) or read from SMOKE_EMAIL and
// SMOKE_PASSWORD; they are never printed or saved. Use an admin account: the pool, team and settings need one.
import { createInterface } from 'node:readline'

const arg = (name, fallback) => {
  const i = process.argv.indexOf(`--${name}`)
  return i > -1 ? process.argv[i + 1] : fallback
}
const APP = arg('app', 'https://influencehub-xi.vercel.app').replace(/\/$/, '')
const API = arg('api', 'https://influencehub-api-p4pp.onrender.com').replace(/\/$/, '')
const V1 = `${APP}/api/v1`

function ask(question, hidden = false) {
  const rl = createInterface({ input: process.stdin, output: process.stdout, terminal: true })
  if (hidden) rl._writeToOutput = (s) => rl.output.write(s.startsWith(question) ? s : s.includes('\n') ? '\n' : '')
  return new Promise((resolve) => rl.question(question, (answer) => (rl.close(), resolve(answer.trim()))))
}

let failed = 0
async function check(label, fn) {
  const started = Date.now()
  try {
    const detail = await fn()
    console.log(`PASS  ${label}${detail ? ` (${detail})` : ''}  ${Date.now() - started} ms`)
  } catch (err) {
    failed++
    console.log(`FAIL  ${label}: ${err instanceof Error ? err.message : err}`)
  }
}
const expectStatus = (res, ...ok) => {
  if (!ok.includes(res.status)) throw new Error(`HTTP ${res.status}`)
}

let cookie = ''
const get = (path) => fetch(`${V1}${path}`, { headers: cookie ? { cookie } : {} })
const count = (body) => {
  const n = Array.isArray(body) ? body.length : (body?.total ?? body?.items?.length)
  return n === undefined ? '' : `${n} items`
}

console.log(`App ${APP}\nAPI ${API}\n`)
await check('API /health', async () => {
  const res = await fetch(`${API}/health`)
  expectStatus(res, 200)
  return (await res.json()).status
})
await check('App page loads', async () => {
  const res = await fetch(APP)
  expectStatus(res, 200)
  if (!(await res.text()).includes('<div id="root">')) throw new Error('no app shell in the page')
})
await check('Signed out: /me refused through the proxy', async () => expectStatus(await get('/me'), 401))
await check('Direct API calls refused (only Vercel may call it)', async () => {
  const res = await fetch(`${API}/api/v1/me`)
  expectStatus(res, 401, 403)
  return res.status === 403 ? 'ORIGIN_SECRET on' : 'ORIGIN_SECRET not set on Render yet'
})
await check('Unknown file refused', async () => {
  const res = await fetch(`${V1}/files/smoke-test-missing`)
  expectStatus(res, 401, 404)
  return `HTTP ${res.status}`
})

const email = process.env.SMOKE_EMAIL?.trim() || (await ask('Admin email: '))
const password = process.env.SMOKE_PASSWORD || (await ask('Password (not shown): ', true))
await check('Sign in', async () => {
  const res = await fetch(`${V1}/auth/sign-in`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email, password }),
  })
  expectStatus(res, 200)
  cookie = (res.headers.getSetCookie?.() ?? []).map((c) => c.split(';')[0]).join('; ')
  if (!cookie) throw new Error('no session cookie')
  return `role ${(await res.json()).role}`
})

if (cookie) {
  for (const [label, path] of [
    ['Me', '/me'],
    ['Dashboard', '/dashboard/summary'],
    ['Influencers list', '/influencers?page=1&page_size=25'],
    ['Filter options', '/influencers/filter-options'],
    ['Unassigned Pool', '/pool?page=1&page_size=25'],
    ['Possible duplicates', '/duplicates'],
    ['Pipeline', '/pipeline'],
    ['Calls & follow-ups', '/calls/follow-ups'],
    ['Welcome Kits', '/packages'],
    ['Documents', '/documents'],
    ['Rejected', '/influencers/rejected'],
    ['Categories', '/categories'],
    ['Team', '/team'],
    ['Saved views', '/saved-views'],
    ['Integrations', '/integrations'],
    ['Pool settings', '/settings/pool'],
  ]) {
    await check(label, async () => {
      const res = await get(path)
      expectStatus(res, 200)
      return count(await res.json())
    })
  }
  await check('Sign out', async () => {
    const res = await fetch(`${V1}/auth/sign-out`, { method: 'POST', headers: { cookie } })
    expectStatus(res, 200, 204)
    cookie = ''
    expectStatus(await get('/me'), 401)
  })
}

console.log(`\n${failed ? `${failed} check(s) FAILED` : 'All checks passed'}`)
process.exit(failed ? 1 : 0)
