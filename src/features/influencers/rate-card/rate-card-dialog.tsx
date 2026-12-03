import { toast } from 'sonner'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import type { RateCard } from '@/types'
import { useUpdateInfluencer } from '../detail-queries'
import { RateCardForm } from './rate-card-form'

export interface RateCardDialogProps {
  influencer: { id: string; name: string; rate_card?: RateCard | null }
  open: boolean
  /** A user close (cancel, Esc, outside click). */
  onOpenChange: (open: boolean) => void
  /** After the card is saved. */
  onSaved: () => void
  /** Shown after the creator's name, e.g. "Step 3 of 3 · …". */
  note?: string
  /** Admin override into Onboarded: the step can be skipped. */
  onSkip?: () => void
}

/** The Onboarded step that asks for the rate card: prefilled when they have one, so it is a quick confirm. */
export function RateCardDialog({ influencer, open, onOpenChange, onSaved, note, onSkip }: RateCardDialogProps) {
  const update = useUpdateInfluencer(influencer.id)
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Rate card</DialogTitle>
          <DialogDescription>
            {influencer.name}
            {note && ` · ${note}`}
          </DialogDescription>
        </DialogHeader>
        <RateCardForm
          idPrefix="step-rate"
          card={influencer.rate_card}
          required={!onSkip}
          submitLabel="Save rate card"
          onCancel={() => onOpenChange(false)}
          onSkip={onSkip}
          onSubmit={async (input) => {
            await update.mutateAsync({ rate_card: input })
            toast.success('Rate card saved')
            onSaved()
          }}
        />
      </DialogContent>
    </Dialog>
  )
}
