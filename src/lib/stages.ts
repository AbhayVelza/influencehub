import { can } from '@/lib/permissions'
import type { Role, Stage } from '@/types'

/** Standard transitions. `on_hold` additionally returns to its previous stage. */
export const STAGE_TRANSITIONS: Record<Stage, Stage[]> = {
  data_gathered: ['contacted', 'on_hold', 'rejected'],
  contacted: ['onboarded', 'on_hold', 'rejected'],
  onboarded: ['package_sent', 'on_hold', 'rejected'],
  package_sent: ['delivered', 'onboarded'],
  delivered: [],
  on_hold: ['rejected'],
  rejected: ['data_gathered'],
}

/** Stages an influencer has to have a current agreement on file for (the dashboard's "Onboarded without agreement"). */
export const ONBOARDED_OR_LATER: Stage[] = ['onboarded', 'package_sent', 'delivered']

/** What must exist before an influencer can enter a stage. */
export type StageRequirement = 'interested_call' | 'package_with_tracking' | 'agreement_and_insights'

/**
 * The moves this role may make: the standard transitions, nothing else (there is no override). Roles without
 * `stage:change` (admin, brand specialist) have none; only roles with `stage:reopen` can reopen a rejected creator.
 */
export function getStandardTransitions(from: Stage, role: Role, previousStage?: Stage | null): Stage[] {
  if (!can(role, 'stage:change')) return []
  if (from === 'rejected') {
    return can(role, 'stage:reopen') ? STAGE_TRANSITIONS.rejected : []
  }
  if (from === 'on_hold') {
    const back = previousStage && previousStage !== 'on_hold' ? [previousStage] : []
    return [...back, ...STAGE_TRANSITIONS.on_hold]
  }
  return STAGE_TRANSITIONS[from]
}
