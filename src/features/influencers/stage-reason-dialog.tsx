import { useState, type FormEvent } from 'react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { STAGE_META } from '@/lib/constants'
import type { Stage } from '@/types'

export type ReasonState = { target: { name: string; stage: Stage }; to: Stage } | null
const REASON_MAX = 500

/** Confirm putting a creator on hold or rejecting them, with an optional reason. */
export function StageReasonDialog({
  state,
  pending,
  onCancel,
  onSubmit,
}: {
  state: ReasonState
  pending: boolean
  onCancel: () => void
  onSubmit: (reason: string | undefined) => void
}) {
  const [reason, setReason] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [shownFor, setShownFor] = useState<ReasonState>(null)
  // Fresh field each time the dialog opens for a new move.
  if (state !== shownFor) {
    setShownFor(state)
    setReason('')
    setError(null)
  }

  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (!state) return
    if (reason.trim().length > REASON_MAX) return setError(`At most ${REASON_MAX} characters`)
    onSubmit(reason.trim() || undefined)
  }

  const target = state ? STAGE_META[state.to].label : ''

  return (
    <Dialog open={state !== null} onOpenChange={(open) => !open && !pending && onCancel()}>
      <DialogContent className="sm:max-w-md">
        <form onSubmit={submit} className="space-y-4" noValidate>
          <DialogHeader>
            <DialogTitle>
              {state?.to === 'rejected' ? `Reject ${state.target.name}?` : `Put ${state?.target.name} on hold?`}
            </DialogTitle>
            <DialogDescription>The reason is saved in the activity log.</DialogDescription>
          </DialogHeader>
          <div className="grid gap-1.5">
            <Label htmlFor="stage-reason">
              Reason <span className="font-normal text-muted-foreground">(optional)</span>
            </Label>
            <Textarea
              id="stage-reason"
              rows={3}
              value={reason}
              autoFocus
              aria-invalid={!!error}
              onChange={(e) => {
                setReason(e.target.value)
                setError(null)
              }}
            />
            {error && <p className="text-small text-error">{error}</p>}
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onCancel} disabled={pending}>
              Cancel
            </Button>
            <Button type="submit" variant={state?.to === 'rejected' ? 'destructive' : 'default'} disabled={pending}>
              Move to {target}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

