import { ChevronDown, CornerUpLeft, ShieldAlert } from 'lucide-react'
import { StageDot } from '@/components/common/stage-badge'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { useMe } from '@/hooks/use-me'
import { STAGE_META } from '@/lib/constants'
import { missingOnboardingDocuments } from '@/lib/documents'
import { hasRate } from '@/lib/rate-card'
import { getOverrideTargets, getStandardTransitions } from '@/lib/stages'
import { cn } from '@/lib/utils'
import type { Influencer, Stage } from '@/types'
import { useStageMover } from '../stage-mover'

interface StageControlProps {
  influencer: Influencer
  previousStage: Stage | null
  /** An "interested" call exists, so Contacted needs no modal. */
  hasInterestedCall: boolean
  /** A package with courier + tracking exists, so Welcome Kit needs no modal. */
  hasTrackedPackage: boolean
}

export function StageControl({ influencer, previousStage, hasInterestedCall, hasTrackedPackage }: StageControlProps) {
  const { data: me } = useMe()
  const mover = useStageMover()

  if (!me) return null
  const from = influencer.stage
  const standard = getStandardTransitions(from, me.role, previousStage)
  // Up to Onboarded only, and none once the creator is onboarded (src/lib/stages.ts).
  const overrides = getOverrideTargets(from, me.role, { previousStage, everOnboarded: influencer.ever_onboarded })

  // Entering Onboarded from Contacted needs a current agreement, an insights summary and a rate card (resuming from
  // hold doesn't). An override into Onboarded always opens the mover's steps (agreement if missing, optional rate card).
  const needsDocuments = (to: Stage) => to === 'onboarded' && from === 'contacted'
  const hasAgreement = !!influencer.documents?.has_agreement
  const missingDocuments = missingOnboardingDocuments(influencer.documents)
  const hasDocuments = missingDocuments.length === 0
  const hasRateCard = hasRate(influencer.rate_card)

  const requirementMet = (to: Stage) =>
    to === 'contacted' ? hasInterestedCall : to === 'package_sent' ? hasTrackedPackage : needsDocuments(to) ? hasDocuments && hasRateCard : undefined

  const hint = (to: Stage) => {
    if (to === 'contacted' && !hasInterestedCall) return 'Log call…'
    if (to === 'package_sent' && !hasTrackedPackage) return 'Create Welcome Kit…'
    if (needsDocuments(to) && !hasDocuments) {
      if (missingDocuments.length === 2) return 'Upload agreement + insights…'
      return missingDocuments[0] === 'agreement' ? 'Upload agreement…' : 'Upload insights…'
    }
    if (needsDocuments(to) && !hasRateCard) return 'Add rate card…'
    if (to === previousStage && from === 'on_hold') return 'Resume'
    if (to === 'on_hold' || to === 'rejected') return '…'
    return null
  }

  const meta = STAGE_META[from]

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            variant="outline"
            className={cn('ring-1 ring-inset', meta.badge)}
            disabled={mover.pending}
            aria-label={`Stage: ${meta.label}. Change stage`}
          >
            <StageDot stage={from} className="size-2" />
            {meta.label}
            <ChevronDown className="opacity-60" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="w-64">
          <DropdownMenuGroup>
            <DropdownMenuLabel className="text-small text-muted-foreground">Move to</DropdownMenuLabel>
            {standard.length === 0 && <DropdownMenuItem disabled>No standard moves from {meta.label}</DropdownMenuItem>}
            {standard.map((to) => (
              <DropdownMenuItem key={to} onSelect={() => mover.requestMove(influencer, to, { requirementMet: requirementMet(to) })}>
                <StageDot stage={to} />
                {STAGE_META[to].label}
                {hint(to) && <span className="ml-auto text-small text-muted-foreground">{hint(to)}</span>}
              </DropdownMenuItem>
            ))}
          </DropdownMenuGroup>
          {overrides.length > 0 && (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuGroup>
                <DropdownMenuLabel className="flex items-center gap-1.5 text-small text-muted-foreground">
                  <ShieldAlert className="size-3.5" />
                  Override (admin)
                </DropdownMenuLabel>
                {overrides.map((to) => (
                  <DropdownMenuItem
                    key={to}
                    onSelect={() => mover.requestMove(influencer, to, { override: true })}
                  >
                    <StageDot stage={to} />
                    {STAGE_META[to].label}
                    {to === 'onboarded' && !hasAgreement && <span className="ml-auto text-small text-muted-foreground">Upload agreement…</span>}
                  </DropdownMenuItem>
                ))}
              </DropdownMenuGroup>
            </>
          )}
        </DropdownMenuContent>
      </DropdownMenu>

      {from === 'on_hold' && previousStage && (
        <Button onClick={() => mover.requestMove(influencer, previousStage)} disabled={mover.pending}>
          <CornerUpLeft />
          Resume to {STAGE_META[previousStage].label}
        </Button>
      )}

      {mover.dialogs}
    </>
  )
}
