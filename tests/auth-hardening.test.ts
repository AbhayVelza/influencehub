import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { db } from '@/backend/db'
import { mayUploadTo } from '@/backend/documents'
import { addressFromHeaders, createLockout } from '../server/lockout'
import { ADMIN, addMember, api, influencer, resetWorkspace } from './harness'

const headers = (h: Record<string, string>) => (name: string) => h[name]

describe('client address', () => {
  it('ignores the leftmost X-Forwarded-For entry (the caller writes it); uses the rightmost hop', () => {
    expect(addressFromHeaders(headers({ 'x-forwarded-for': '1.1.1.1, 2.2.2.2, 3.3.3.3' }), false)).toBe('3.3.3.3')
    expect(addressFromHeaders(headers({ 'x-forwarded-for': '9.9.9.9' }), false)).toBe('9.9.9.9')
    expect(addressFromHeaders(headers({}), false)).toBe('direct')
  })

  it('trusts the Vercel headers only when ORIGIN_SECRET is set (so only Vercel can reach the API)', () => {
    const h = headers({ 'x-vercel-forwarded-for': '5.5.5.5', 'x-real-ip': '6.6.6.6', 'x-forwarded-for': '1.1.1.1, 7.7.7.7' })
    expect(addressFromHeaders(h, true)).toBe('5.5.5.5')
    expect(addressFromHeaders(headers({ 'x-real-ip': '6.6.6.6', 'x-forwarded-for': '7.7.7.7' }), true)).toBe('6.6.6.6')
    expect(addressFromHeaders(headers({ 'x-forwarded-for': '1.1.1.1, 7.7.7.7' }), true)).toBe('7.7.7.7')
    // Without the secret anyone can send these headers, so they are not used.
    expect(addressFromHeaders(h, false)).toBe('7.7.7.7')
  })
})

describe('wrong-password lockout', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  it('locks an email only for the address that failed, so a stranger cannot lock a colleague out', () => {
    const lock = createLockout()
    for (let i = 0; i < 5; i++) lock.fail('a@x.com', '1.1.1.1')
    expect(lock.isLocked('a@x.com', '1.1.1.1')).toBe(true)
    expect(lock.isLocked('A@x.com', '1.1.1.1')).toBe(true)
    expect(lock.isLocked('a@x.com', '2.2.2.2')).toBe(false)
    expect(lock.isLocked('b@x.com', '1.1.1.1')).toBe(false)
  })

  it('still locks an address after 20 wrong passwords across emails', () => {
    const lock = createLockout()
    for (let i = 0; i < 20; i++) lock.fail(`u${i}@x.com`, '1.1.1.1')
    expect(lock.isLocked('new@x.com', '1.1.1.1')).toBe(true)
    expect(lock.isLocked('new@x.com', '2.2.2.2')).toBe(false)
  })

  it('unlocks after 15 minutes and clears on a right password', () => {
    const lock = createLockout()
    for (let i = 0; i < 5; i++) lock.fail('a@x.com', '1.1.1.1')
    vi.advanceTimersByTime(15 * 60 * 1000 + 1)
    expect(lock.isLocked('a@x.com', '1.1.1.1')).toBe(false)
    for (let i = 0; i < 4; i++) lock.fail('a@x.com', '1.1.1.1')
    lock.clear('a@x.com', '1.1.1.1')
    lock.fail('a@x.com', '1.1.1.1')
    expect(lock.isLocked('a@x.com', '1.1.1.1')).toBe(false)
  })
})

describe('upload ownership', () => {
  beforeEach(resetWorkspace)

  it('presign records the member; only that member may PUT the file', async () => {
    const exec = await addMember('executive')
    const other = await addMember('executive', 'Other executive')
    const id = await influencer('riya', exec.id)
    const presign = await api('POST', '/documents/presign', {
      as: exec.id,
      body: { influencer_id: id, type: 'agreement', file_name: 'f.pdf', content_type: 'application/pdf', size: 10 },
    })
    expect(presign.status).toBe(200)
    const upload = db.documentUploads.get(presign.body.key)!
    expect(upload.member_id).toBe(exec.id)
    expect(mayUploadTo(upload, exec.id)).toBe(true)
    expect(mayUploadTo(upload, other.id)).toBe(false)
    expect(mayUploadTo(upload, ADMIN)).toBe(false)
    expect(mayUploadTo(upload, undefined)).toBe(false)
  })
})
