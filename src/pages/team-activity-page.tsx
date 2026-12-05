import { ArrowLeft, UsersRound } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { DateInput } from '@/components/common/date-input'
import { PageHeader } from '@/components/common/page-header'
import { PersonAvatar } from '@/components/common/person-avatar'
import { RelativeTime } from '@/components/common/relative-time'
import { EmptyState, ErrorState } from '@/components/common/states'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { PERIOD_CHOICES, parseCustomDates, resolvePeriod, type PeriodChoice } from '@/features/team-activity/period'
import { useMemberActivity, useTeamActivity, type TeamPeriod } from '@/features/team-activity/queries'
import { useTeamMap } from '@/hooks/use-team'
import { describeActivity } from '@/lib/activity-text'
import { CALL_OUTCOME_META, ROLE_LABEL, STAGE_META } from '@/lib/constants'
import { dayToInput, formatDay, formatNumber } from '@/lib/format'
import { cn } from '@/lib/utils'
import type { TeamActivityRow } from '@/types'

const ALL = 'all'

const isChoice = (v: string | null): v is PeriodChoice => PERIOD_CHOICES.some((c) => c.value === v)

function periodLabel(p: TeamPeriod) {
  return p.from === p.to ? formatDay(p.from) : `${formatDay(p.from)} – ${formatDay(p.to)}`
}

function Stat({ label, value, tone }: { label: string; value: number; tone?: 'warn' }) {
  return (
    <div className="rounded-2xl bg-surface-container-low/60 p-space-md" data-testid={`stat-${label.toLowerCase().replace(/[^a-z]+/g, '-')}`}>
      <p className="text-small tracking-wider text-muted-foreground uppercase">{label}</p>
      <p className={cn('mt-1 text-h2 font-semibold tracking-tight text-primary tabular-nums', tone === 'warn' && value > 0 && 'text-error')}>
        {formatNumber(value)}
      </p>
    </div>
  )
}

function TableSkeleton() {
  return (
    <div className="space-y-2" aria-busy="true" aria-label="Loading team activity">
      {Array.from({ length: 5 }, (_, i) => (
        <Skeleton key={i} className="h-11 w-full" />
      ))}
    </div>
  )
}

/** "All members": one row per member with their counts; a row opens that member. */
function SummaryTable({ rows, onOpen }: { rows: TeamActivityRow[]; onOpen: (userId: string) => void }) {
  if (rows.length === 0) {
    return <EmptyState icon={UsersRound} title="No executives or managers yet" description="Add team members in Settings." />
  }
  const head = (text: string) => <TableHead className="text-right whitespace-nowrap">{text}</TableHead>
  return (
    <div className="overflow-x-auto">
      <Table className="min-w-[56rem]" aria-label="All members">
        <TableHeader>
          <TableRow>
            <TableHead>Member</TableHead>
            {head('Creators')}
            {head('Calls')}
            {head('Follow-ups today')}
            {head('Overdue')}
            {head('Stage moves')}
            {head('Onboarded')}
            {head('Welcome Kits sent')}
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((r) => (
            <TableRow
              key={r.user_id}
              tabIndex={0}
              className="cursor-pointer"
              onClick={() => onOpen(r.user_id)}
              onKeyDown={(e) => e.key === 'Enter' && onOpen(r.user_id)}
            >
              <TableCell>
                <span className="flex min-w-0 items-center gap-2">
                  <PersonAvatar name={r.name} className="size-7" aria-hidden />
                  <span className="min-w-0">
                    <span className="block truncate font-medium">{r.name}</span>
                    <span className="block text-small text-muted-foreground">{ROLE_LABEL[r.role]}</span>
                  </span>
                </span>
              </TableCell>
              <TableCell className="text-right tabular-nums">{formatNumber(r.owned)}</TableCell>
              <TableCell className="text-right tabular-nums">{formatNumber(r.calls)}</TableCell>
              <TableCell className="text-right tabular-nums">{formatNumber(r.follow_ups_today)}</TableCell>
              <TableCell className={cn('text-right tabular-nums', r.follow_ups_overdue > 0 && 'font-medium text-error')}>
                {formatNumber(r.follow_ups_overdue)}
              </TableCell>
              <TableCell className="text-right tabular-nums">{formatNumber(r.stage_moves)}</TableCell>
              <TableCell className="text-right tabular-nums">{formatNumber(r.onboardings)}</TableCell>
              <TableCell className="text-right tabular-nums">{formatNumber(r.kits_sent)}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  )
}

function MemberRecent({ userId, period }: { userId: string; period: TeamPeriod }) {
  const recent = useMemberActivity(userId, period)
  const team = useTeamMap()
  if (recent.isPending) return <TableSkeleton />
  if (recent.isError) return <ErrorState title="Couldn’t load recent activity" error={recent.error} onRetry={() => recent.refetch()} />
  if (recent.data.items.length === 0) return <p className="py-6 text-center text-body text-muted-foreground">No activity in this period.</p>
  return (
    <ol className="divide-y divide-surface-container" aria-label="Recent activity">
      {recent.data.items.map((a) => {
        const { text } = describeActivity(a, team)
        return (
          <li key={a.id} className="flex flex-wrap items-baseline gap-x-2 py-2.5 text-body">
            <Link to={`/influencers/${a.influencer_id}`} className="font-medium text-primary hover:underline">
              {a.influencer.name}
            </Link>
            <span className="text-on-surface">{text}</span>
            <span className="ml-auto text-small text-muted-foreground">
              <RelativeTime iso={a.created_at} />
            </span>
          </li>
        )
      })}
    </ol>
  )
}

/** One member: what they own, did and have due, over the period. */
function MemberView({ row, period }: { row: TeamActivityRow; period: TeamPeriod }) {
  const maxStage = Math.max(1, ...row.owned_by_stage.map((s) => s.count))
  const maxOutcome = Math.max(1, ...row.call_outcomes.map((o) => o.count))
  return (
    <div className="space-y-space-md" data-testid="member-view">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <Stat label="Calls logged" value={row.calls} />
        <Stat label="Stage moves" value={row.stage_moves} />
        <Stat label="Onboardings" value={row.onboardings} />
        <Stat label="Welcome Kits sent" value={row.kits_sent} />
        <Stat label="Follow-ups today" value={row.follow_ups_today} />
        <Stat label="Overdue follow-ups" value={row.follow_ups_overdue} tone="warn" />
      </div>
      <div className="grid gap-space-md lg:grid-cols-2">
        <Card className="gap-4 [--card-spacing:--spacing(5)]">
          <CardHeader>
            <CardTitle>Creators owned · {formatNumber(row.owned)}</CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="space-y-2">
              {row.owned_by_stage.map(({ stage, count }) => (
                <li key={stage} className="grid grid-cols-[8rem_1fr_3rem] items-center gap-3 text-body">
                  <span className="flex items-center gap-2">
                    <span aria-hidden className={cn('size-2.5 shrink-0 rounded-full', STAGE_META[stage].dot)} />
                    {STAGE_META[stage].label}
                  </span>
                  <span className="h-2 overflow-hidden rounded-full bg-surface-container">
                    <span className="block h-full rounded-full" style={{ width: `${(count / maxStage) * 100}%`, background: STAGE_META[stage].hex }} />
                  </span>
                  <span className="text-right tabular-nums">{formatNumber(count)}</span>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
        <Card className="gap-4 [--card-spacing:--spacing(5)]">
          <CardHeader>
            <CardTitle>Calls by outcome · {formatNumber(row.calls)}</CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="space-y-2">
              {row.call_outcomes.map(({ outcome, count }) => (
                <li key={outcome} className="grid grid-cols-[8rem_1fr_3rem] items-center gap-3 text-body">
                  <span>{CALL_OUTCOME_META[outcome].label}</span>
                  <span className="h-2 overflow-hidden rounded-full bg-surface-container">
                    <span className="block h-full rounded-full bg-[var(--chart-series-1)]" style={{ width: `${(count / maxOutcome) * 100}%` }} />
                  </span>
                  <span className="text-right tabular-nums">{formatNumber(count)}</span>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      </div>
      <Card className="gap-4 [--card-spacing:--spacing(5)]">
        <CardHeader>
          <CardTitle>Recent activity · {periodLabel(period)}</CardTitle>
        </CardHeader>
        <CardContent>
          <MemberRecent userId={row.user_id} period={period} />
        </CardContent>
      </Card>
    </div>
  )
}

export default function TeamActivityPage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const choiceParam = searchParams.get('period')
  const choice: PeriodChoice = isChoice(choiceParam) ? choiceParam : 'today'
  const memberId = searchParams.get('member')
  const customFrom = searchParams.get('from') ?? undefined
  const customTo = searchParams.get('to') ?? undefined
  const period = resolvePeriod(choice, { from: customFrom, to: customTo })

  const update = (patch: Record<string, string | null>) =>
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev)
        for (const [k, v] of Object.entries(patch)) {
          if (v === null) next.delete(k)
          else next.set(k, v)
        }
        return next
      },
      { replace: true },
    )

  // Typed custom dates; applied together, as dd/MM/yyyy.
  const [fromText, setFromText] = useState(dayToInput(customFrom))
  const [toText, setToText] = useState(dayToInput(customTo))
  const [dateError, setDateError] = useState<string | null>(null)
  const applyDates = (event: FormEvent) => {
    event.preventDefault()
    const parsed = parseCustomDates(fromText, toText)
    if ('error' in parsed) return setDateError(parsed.error)
    setDateError(null)
    update({ period: 'custom', from: parsed.period.from, to: parsed.period.to })
  }

  // Until custom dates are applied, the page shows today (the controls explain what is missing).
  const shown: TeamPeriod = period ?? resolvePeriod('today', {})!
  const query = useTeamActivity(shown)
  const rows = query.data?.members ?? []
  const member = rows.find((r) => r.user_id === memberId) ?? null

  return (
    <div className="space-y-space-lg px-4 py-6 sm:px-6 lg:px-space-xl lg:py-space-lg">
      <PageHeader
        title="Team activity"
        description="Who is doing what: every executive and manager, over the period you pick."
      />

      <div className="flex flex-wrap items-end gap-space-sm">
        <div className="grid gap-1">
          <Label htmlFor="team-member" className="text-small tracking-wider text-muted-foreground uppercase">
            Team member
          </Label>
          <Select value={member ? member.user_id : ALL} onValueChange={(v) => update({ member: v === ALL ? null : v })}>
            <SelectTrigger id="team-member" className="w-56" aria-label="Team member">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>All members</SelectItem>
              {rows.map((r) => (
                <SelectItem key={r.user_id} value={r.user_id}>
                  {r.name} · {ROLE_LABEL[r.role]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="grid gap-1">
          <span className="text-small tracking-wider text-muted-foreground uppercase">Period</span>
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Period">
            {PERIOD_CHOICES.map((c) => (
              <Button
                key={c.value}
                size="sm"
                variant={choice === c.value ? 'default' : 'outline'}
                aria-pressed={choice === c.value}
                onClick={() => update({ period: c.value === 'today' ? null : c.value })}
              >
                {c.label}
              </Button>
            ))}
          </div>
        </div>
        {choice === 'custom' && (
          <form onSubmit={applyDates} className="flex flex-wrap items-end gap-2" noValidate aria-label="Custom dates">
            <div className="grid gap-1">
              <Label htmlFor="team-from" className="text-small">
                From
              </Label>
              <DateInput id="team-from" className="w-40" value={fromText} onChange={(e) => setFromText(e.target.value)} onPick={setFromText} />
            </div>
            <div className="grid gap-1">
              <Label htmlFor="team-to" className="text-small">
                To
              </Label>
              <DateInput id="team-to" className="w-40" value={toText} onChange={(e) => setToText(e.target.value)} onPick={setToText} />
            </div>
            <Button type="submit" size="sm">
              Apply
            </Button>
          </form>
        )}
      </div>
      {dateError && <p className="text-small text-error">{dateError}</p>}
      {choice === 'custom' && !period && !dateError && (
        <p className="text-small text-muted-foreground">Pick a start and end date to see a custom period. Showing today meanwhile.</p>
      )}

      <p className="text-small text-muted-foreground">
        {periodLabel(shown)} · calls, stage moves, onboardings and Welcome Kits count within these dates; creators owned and follow-ups are as of now.
      </p>

      {query.isPending ? (
        <TableSkeleton />
      ) : query.isError ? (
        <ErrorState title="Couldn’t load team activity" error={query.error} onRetry={() => query.refetch()} />
      ) : member ? (
        <div className="space-y-space-md">
          <Button variant="ghost" size="sm" className="-ml-3 text-muted-foreground" onClick={() => update({ member: null })}>
            <ArrowLeft />
            All members
          </Button>
          <h2 className="flex items-center gap-2 text-h2 font-semibold tracking-tight text-primary">
            <PersonAvatar name={member.name} className="size-8" aria-hidden />
            {member.name}
            <span className="text-body font-normal text-muted-foreground">{ROLE_LABEL[member.role]}</span>
          </h2>
          <MemberView row={member} period={shown} />
        </div>
      ) : (
        <Card className={cn('p-0', query.isPlaceholderData && 'opacity-70')}>
          <SummaryTable rows={rows} onOpen={(userId) => update({ member: userId })} />
        </Card>
      )}
    </div>
  )
}
