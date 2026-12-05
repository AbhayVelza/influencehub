import { ALL_STAGES, CALL_OUTCOMES } from '@/lib/constants'
import { todayKey } from '@/lib/format'
import type { ActivityWithInfluencer, CallOutcome, Stage, TeamActivityRow } from '@/types'
import { followUpBucket } from './handlers/calls'
import { db, findInfluencer, toSummary } from './db'

/** The most days one request may span. */
export const MAX_PERIOD_DAYS = 366
const DAY_MS = 86_400_000
const DAY_KEY = /^\d{4}-\d{2}-\d{2}$/

export interface Period {
  from: string
  to: string
  /** First instant of `from` (00:00 IST) as a UTC ISO string: comparable with stored timestamps. */
  start: string
  /** First instant after `to` (the next midnight IST). */
  end: string
}

const istMidnight = (day: string) => Date.parse(`${day}T00:00:00+05:30`)
const istDay = (ms: number) => new Date(ms).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' })

/** `from` and `to` are IST calendar days (yyyy-MM-dd, both included); both default to today. Null when invalid. */
export function parsePeriod(fromParam: string | null, toParam: string | null): Period | null {
  const from = fromParam || toParam || todayKey()
  const to = toParam || fromParam || todayKey()
  if (!DAY_KEY.test(from) || !DAY_KEY.test(to)) return null
  const start = istMidnight(from)
  const last = istMidnight(to)
  if (Number.isNaN(start) || Number.isNaN(last)) return null
  // A day that does not exist (2026-02-30) rolls over: only exact dates count.
  if (istDay(start) !== from || istDay(last) !== to) return null
  if (last < start || (last - start) / DAY_MS >= MAX_PERIOD_DAYS) return null
  return { from, to, start: new Date(start).toISOString(), end: new Date(last + DAY_MS).toISOString() }
}

const inPeriod = (iso: string | null | undefined, p: Period) => !!iso && iso >= p.start && iso < p.end

/** Who shows on the Team activity page: active executives and managers. */
export const trackedMembers = () => db.team.filter((m) => m.is_active && (m.role === 'executive' || m.role === 'manager'))

type Working = TeamActivityRow & { stages: number[]; outcomes: Map<CallOutcome, number> }

/**
 * One row per tracked member, computed from the stored creators, calls, activities and Welcome Kits in a few passes
 * (NFR-01: 100,000 creators). Counts over the period: calls logged, stage moves they made, onboardings, Welcome Kits
 * sent to creators they own. Counts as of now: creators owned (by stage) and follow-ups due.
 */
export function computeTeamActivity(p: Period): TeamActivityRow[] {
  const rows = new Map<string, Working>()
  for (const m of trackedMembers()) {
    rows.set(m.id, {
      user_id: m.id,
      name: m.name,
      role: m.role,
      owned: 0,
      owned_by_stage: [],
      calls: 0,
      call_outcomes: [],
      follow_ups_today: 0,
      follow_ups_overdue: 0,
      stage_moves: 0,
      onboardings: 0,
      kits_sent: 0,
      stages: new Array<number>(ALL_STAGES.length).fill(0),
      outcomes: new Map(),
    })
  }

  const stageIndex = new Map<Stage, number>(ALL_STAGES.map((s, i) => [s, i]))
  const ownerOf = new Map<string, string>()
  for (const inf of db.influencers) {
    if (!inf.assigned_to) continue
    ownerOf.set(inf.id, inf.assigned_to)
    const row = rows.get(inf.assigned_to)
    if (!row) continue
    row.owned += 1
    row.stages[stageIndex.get(inf.stage)!]! += 1
  }

  // A follow-up set without a call (a call_back row) is not a call made.
  const followUpOnly = new Set<string>()
  for (const a of db.activities) {
    if (a.type === 'call_logged' && a.payload.follow_up_only) {
      followUpOnly.add(String(a.payload.call_id))
      continue
    }
    if (a.type !== 'stage_changed' || !a.actor || !inPeriod(a.created_at, p)) continue
    const row = rows.get(a.actor)
    if (!row) continue
    row.stage_moves += 1
    // A returned Welcome Kit going back to Onboarded is not an onboarding.
    if (a.payload.to === 'onboarded' && a.payload.from !== 'package_sent') row.onboardings += 1
  }

  const today = todayKey()
  for (const c of db.calls) {
    if (inPeriod(c.created_at, p) && !followUpOnly.has(c.id)) {
      const row = rows.get(c.called_by)
      if (row) {
        row.calls += 1
        row.outcomes.set(c.outcome, (row.outcomes.get(c.outcome) ?? 0) + 1)
      }
    }
    if (c.follow_up_date && !c.follow_up_done) {
      const bucket = followUpBucket(c, today)
      if (bucket === 'today' || bucket === 'overdue') {
        const row = rows.get(ownerOf.get(c.influencer_id) ?? c.called_by)
        if (row) row[bucket === 'today' ? 'follow_ups_today' : 'follow_ups_overdue'] += 1
      }
    }
  }

  for (const pkg of db.packages) {
    if (!inPeriod(pkg.sent_at, p)) continue
    const row = rows.get(ownerOf.get(pkg.influencer_id) ?? '')
    if (row) row.kits_sent += 1
  }

  return [...rows.values()]
    .map(({ stages, outcomes, ...row }) => ({
      ...row,
      owned_by_stage: ALL_STAGES.map((stage, i) => ({ stage, count: stages[i]! })),
      call_outcomes: CALL_OUTCOMES.map((outcome) => ({ outcome, count: outcomes.get(outcome) ?? 0 })),
    }))
    .sort((a, b) => b.calls - a.calls || b.stage_moves - a.stage_moves || a.name.localeCompare(b.name))
}

/** What one member did in the period, newest first (their own entries in the activity log). */
export function recentActivityFor(userId: string, p: Period, limit = 30): ActivityWithInfluencer[] {
  // Latest first; entries with the same timestamp keep the log's order, newest last written first.
  const mine = db.activities.filter((a) => a.actor === userId && inPeriod(a.created_at, p)).reverse()
  mine.sort((a, b) => b.created_at.localeCompare(a.created_at))
  const out: ActivityWithInfluencer[] = []
  for (const a of mine) {
    const inf = findInfluencer(a.influencer_id)
    if (!inf) continue
    out.push({ ...a, influencer: toSummary(inf) })
    if (out.length >= limit) break
  }
  return out
}
