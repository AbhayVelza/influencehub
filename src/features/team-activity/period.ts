import { TZDate } from '@date-fns/tz'
import { startOfMonth, startOfWeek } from 'date-fns'
import { APP_TIMEZONE } from '@/lib/constants'
import { parseDateInput, toDayKey } from '@/lib/format'
import type { TeamPeriod } from './queries'

export type PeriodChoice = 'today' | 'week' | 'month' | 'custom'

export const PERIOD_CHOICES: { value: PeriodChoice; label: string }[] = [
  { value: 'today', label: 'Today' },
  { value: 'week', label: 'This week' },
  { value: 'month', label: 'This month' },
  { value: 'custom', label: 'Custom dates' },
]

/** The period a choice stands for, in Asia/Kolkata (weeks start Monday). `custom` reads `from` / `to` (yyyy-MM-dd). */
export function resolvePeriod(choice: PeriodChoice, custom: { from?: string; to?: string }, now = Date.now()): TeamPeriod | null {
  const today = new TZDate(now, APP_TIMEZONE)
  const todayKey = toDayKey(today)
  if (choice === 'today') return { from: todayKey, to: todayKey }
  if (choice === 'week') return { from: toDayKey(startOfWeek(today, { weekStartsOn: 1 })), to: todayKey }
  if (choice === 'month') return { from: toDayKey(startOfMonth(today)), to: todayKey }
  if (!custom.from || !custom.to || custom.from > custom.to) return null
  return { from: custom.from, to: custom.to }
}

/** Both fields typed as dd/MM/yyyy: the period they make, or why they do not. */
export function parseCustomDates(from: string, to: string): { period: TeamPeriod } | { error: string } {
  const a = parseDateInput(from)
  const b = parseDateInput(to)
  if (!a || !b) return { error: 'Enter both dates as dd/MM/yyyy' }
  if (a > b) return { error: 'The start date is after the end date' }
  return { period: { from: a, to: b } }
}
