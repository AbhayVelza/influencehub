import { useQueryClient } from '@tanstack/react-query'
import { useRef, useState, type ReactNode } from 'react'
import { toast } from 'sonner'
import { LogCallDialog, type LogCallTarget } from '@/features/calls/log-call-dialog'
import { DocumentUploadDialog, type UploadTarget } from '@/features/documents/document-upload-dialog'
import { PackageDrawer, type PackageTarget } from '@/features/packages/package-drawer'
import { STAGE_META } from '@/lib/constants'
import { missingOnboardingDocuments } from '@/lib/documents'
import { queryKeys } from '@/lib/query'
import { hasRate } from '@/lib/rate-card'
import { ApiError, getErrorMessage, influencersApi } from '@/services'
import type { DocumentType, RateCard, Stage } from '@/types'
import { invalidateInfluencer } from './detail-queries'
import { RateCardDialog } from './rate-card/rate-card-dialog'
import { StageReasonDialog } from './stage-reason-dialog'

export interface MoveTarget {
  id: string
  name: string
  stage: Stage
}

export interface MoveOptions {
  /**
   * Whether the target stage's requirement (interested call / tracked package / agreement + insights + a rate card)
   * is already met.
   * false opens the required modal straight away; undefined tries the move and opens it only if the API
   * answers `requirement_missing`.
   */
  requirementMet?: boolean
  /** Applied while a direct move is in flight (e.g. the pipeline moves the card), undone on failure. */
  optimistic?: { apply: () => void; rollback: () => void }
}

type MoverReasonState = { target: MoveTarget; to: Stage } | null

/**
 * The steps into Onboarded: the documents still to upload (the first one is showing), then the rate card; the move
 * follows the last step.
 */
type OnboardingState = {
  target: MoveTarget
  uploadTarget: UploadTarget & { rate_card?: RateCard | null }
  queue: DocumentType[]
  /** Which step shows: the first document in `queue`, or (once it is empty) the rate card. */
  step: 'documents' | 'rate'
  /** All steps, the rate card included. */
  total: number
  open: boolean
  flowId: number
}

/** "Step 2 of 3: " while there is more than one step, else nothing (the rate card is always the last step). */
const stepLabel = (state: OnboardingState) => (state.total > 1 ? `Step ${state.total - state.queue.length} of ${state.total}: ` : '')

/**
 * Stage moves with the same rules everywhere (detail page, pipeline): required modals, confirmations
 * (the optional reason for On Hold and Rejected). Render `dialogs` once in the component that uses it.
 */
export function useStageMover(): {
  requestMove: (target: MoveTarget, to: Stage, options?: MoveOptions) => Promise<void>
  pending: boolean
  dialogs: ReactNode
} {
  const queryClient = useQueryClient()
  const onboardingFlowIdRef = useRef(0)
  const [pending, setPending] = useState(false)
  const [reasonState, setReasonState] = useState<MoverReasonState>(null)
  const [call, setCall] = useState<{ target: LogCallTarget; open: boolean } | null>(null)
  const [pkg, setPkg] = useState<{ target: PackageTarget; open: boolean } | null>(null)
  const [onboarding, setOnboarding] = useState<OnboardingState | null>(null)

  const move = async (target: MoveTarget, to: Stage, reason?: string, optimistic?: MoveOptions['optimistic']) => {
    optimistic?.apply()
    setPending(true)
    try {
      const updated = await influencersApi.changeStage(target.id, { to, reason })
      queryClient.setQueryData(queryKeys.influencer(target.id), updated)
      void invalidateInfluencer(queryClient, target.id)
      toast.success(`${target.name} moved to ${STAGE_META[to].label}`)
      return 'moved' as const
    } catch (err) {
      optimistic?.rollback()
      if (err instanceof ApiError && err.code === 'requirement_missing') return 'requirement' as const
      toast.error(`Couldn’t move to ${STAGE_META[to].label}`, { description: getErrorMessage(err) })
      return 'failed' as const
    } finally {
      setPending(false)
    }
  }

  const openRequirement = async (target: MoveTarget, to: Stage) => {
    if (to === 'contacted') return setCall({ target, open: true })
    if (to === 'onboarded') {
      const flowId = ++onboardingFlowIdRef.current
      try {
        // A fresh record: what's missing decides the upload steps; its accounts feed the insights platform choice.
        const influencer = await queryClient.fetchQuery({
          queryKey: queryKeys.influencer(target.id),
          queryFn: ({ signal }) => influencersApi.get(target.id, signal),
          staleTime: 0,
        })
        if (onboardingFlowIdRef.current !== flowId) return
        const queue = missingOnboardingDocuments(influencer.documents)
        if (!queue.length && hasRate(influencer.rate_card)) {
          // The record says everything is on file but the server still refuses: say so instead of failing silently.
          if ((await move(target, 'onboarded')) === 'requirement') {
            if (onboardingFlowIdRef.current !== flowId) return
            toast.error('Couldn’t move to Onboarded', {
              description: 'The agreement, an insights summary and a rate card are all needed. Check the Documents tab and the rate card.',
            })
          }
          return
        }
        setOnboarding({
          target,
          uploadTarget: influencer,
          queue,
          step: queue.length ? 'documents' : 'rate',
          total: queue.length + 1,
          open: true,
          flowId,
        })
      } catch (err) {
        if (onboardingFlowIdRef.current !== flowId) return
        toast.error('Couldn’t open the Onboarded steps', { description: getErrorMessage(err) })
      }
      return
    }
    if (to === 'package_sent') {
      try {
        // The drawer prefills the influencer's address, so load the full record.
        const influencer = await queryClient.fetchQuery({
          queryKey: queryKeys.influencer(target.id),
          queryFn: ({ signal }) => influencersApi.get(target.id, signal),
        })
        setPkg({ target: influencer, open: true })
      } catch (err) {
        toast.error('Couldn’t open the Welcome Kit form', { description: getErrorMessage(err) })
      }
    }
  }

  const requestMove = async (target: MoveTarget, to: Stage, options: MoveOptions = {}) => {
    if (to === 'on_hold' || to === 'rejected') return setReasonState({ target, to })
    if ((to === 'contacted' || to === 'onboarded' || to === 'package_sent') && options.requirementMet === false) {
      return openRequirement(target, to)
    }
    if ((await move(target, to, undefined, options.optimistic)) === 'requirement') await openRequirement(target, to)
  }

  /** A user close (cancel, Esc, outside click) drops the flow. */
  const dropOnboarding = () => {
    onboardingFlowIdRef.current += 1
    setOnboarding(null)
  }

  /** Every step is done: make the move. */
  const finishOnboarding = async (state: OnboardingState) => {
    if (onboardingFlowIdRef.current !== state.flowId) return
    setOnboarding(null)
    // Still refused (e.g. a document was deleted meanwhile): rebuild the steps from fresh data.
    const result = await move(state.target, 'onboarded')
    if (onboardingFlowIdRef.current !== state.flowId) return
    if (result === 'requirement') await openRequirement(state.target, 'onboarded')
  }

  const dialogs = (
    <>
      <StageReasonDialog
        state={reasonState}
        pending={pending}
        onCancel={() => setReasonState(null)}
        onSubmit={async (reason) => {
          if (!reasonState) return
          const { target, to } = reasonState
          const result = await move(target, to, reason)
          if (result === 'failed') return
          setReasonState(null)
          if (result !== 'requirement') return
          // Refused for a missing requirement: say so, never close silently.
          toast.error(`Couldn’t move to ${STAGE_META[to].label}`, { description: 'A requirement for this stage is missing.' })
        }}
      />
      {call && (
        <LogCallDialog
          influencer={call.target}
          intent="contacted"
          open={call.open}
          onOpenChange={(open) => setCall((c) => (c ? { ...c, open } : c))}
        />
      )}
      {onboarding && onboarding.step === 'documents' && (
        <DocumentUploadDialog
          influencer={onboarding.uploadTarget}
          type={onboarding.queue[0]}
          note={`${stepLabel(onboarding)}Onboarded needs the agreement, an insights summary and a rate card`}
          open={onboarding.open}
          // A user close (cancel, Esc, outside click) drops the flow. A successful upload doesn't close the dialog:
          // onUploaded below opens the next step.
          onOpenChange={(open) => {
            if (!open) dropOnboarding()
          }}
          closeOnUpload={false}
          onUploaded={() => {
            if (onboardingFlowIdRef.current !== onboarding.flowId) return
            const rest = onboarding.queue.slice(1)
            // The next document, or the rate card once the documents are on file.
            setOnboarding({ ...onboarding, queue: rest, step: rest.length ? 'documents' : 'rate', open: true })
          }}
        />
      )}
      {onboarding && onboarding.step === 'rate' && (
        <RateCardDialog
          influencer={{ ...onboarding.uploadTarget, name: onboarding.target.name }}
          open={onboarding.open}
          note={`${stepLabel(onboarding)}needed to move to Onboarded`}
          onOpenChange={(open) => {
            if (!open) dropOnboarding()
          }}
          onSaved={() => void finishOnboarding(onboarding)}
        />
      )}
      {pkg && (
        <PackageDrawer
          influencer={pkg.target}
          intent="package_sent"
          open={pkg.open}
          onOpenChange={(open) => setPkg((p) => (p ? { ...p, open } : p))}
        />
      )}
    </>
  )

  return { requestMove, pending, dialogs }
}
