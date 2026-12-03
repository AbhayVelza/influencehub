import { zodResolver } from '@hookform/resolvers/zod'
import { useForm } from 'react-hook-form'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { COMPLIMENTARY_PLACEHOLDER, RATE_FIELDS } from '@/lib/rate-card'
import { rateCardFormSchema, rateCardRequiredFormSchema, type RateCardFormInput } from '@/lib/schemas'
import { getErrorMessage } from '@/services'
import type { RateCard, RateCardInput } from '@/types'

const toText = (value: number | null | undefined) => (value == null ? '' : String(value))

export interface RateCardFormProps {
  /** Prefilled when they already have a rate card. */
  card: RateCard | null | undefined
  /** At least one rate is needed (the Onboarded step); the profile editor can leave all three empty. */
  required: boolean
  submitLabel: string
  /** Saves the card; rejecting keeps the form open (the form shows the error). */
  onSubmit: (input: RateCardInput) => Promise<unknown>
  onCancel: () => void
  /** An admin override may skip the step. */
  onSkip?: () => void
  idPrefix?: string
}

/** The rate card inputs: per reel, per post, per story (rupees) and what's complimentary with them. */
export function RateCardForm({ card, required, submitLabel, onSubmit, onCancel, onSkip, idPrefix = 'rate' }: RateCardFormProps) {
  const { register, handleSubmit, formState } = useForm<RateCardFormInput, unknown, RateCardInput>({
    resolver: zodResolver(required ? rateCardRequiredFormSchema : rateCardFormSchema),
    defaultValues: {
      per_reel: toText(card?.per_reel),
      per_post: toText(card?.per_post),
      per_story: toText(card?.per_story),
      complimentary: card?.complimentary ?? '',
    },
  })
  const { errors } = formState
  const rateError = RATE_FIELDS.map(({ key }) => errors[key]?.message).find(Boolean)

  const submit = handleSubmit(async (values) => {
    try {
      await onSubmit(values)
    } catch (err) {
      toast.error('Couldn’t save the rate card', { description: getErrorMessage(err) })
    }
  })

  return (
    <form onSubmit={submit} className="grid gap-3" noValidate aria-label="Rate card">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        {RATE_FIELDS.map(({ key, label, placeholder }) => (
          <div key={key} className="grid gap-1">
            <Label htmlFor={`${idPrefix}-${key}`} className="text-small tracking-wider text-muted-foreground uppercase">
              {label}
            </Label>
            <Input
              id={`${idPrefix}-${key}`}
              inputMode="numeric"
              placeholder={placeholder}
              aria-invalid={!!errors[key]}
              {...register(key)}
            />
          </div>
        ))}
      </div>
      {rateError && (
        <p role="alert" className="text-small text-error">
          {rateError}
        </p>
      )}
      <div className="grid gap-1">
        <Label htmlFor={`${idPrefix}-complimentary`} className="text-small tracking-wider text-muted-foreground uppercase">
          Complimentary
        </Label>
        <Textarea
          id={`${idPrefix}-complimentary`}
          rows={2}
          placeholder={COMPLIMENTARY_PLACEHOLDER}
          aria-invalid={!!errors.complimentary}
          {...register('complimentary')}
        />
        {errors.complimentary && <p className="text-small text-error">{errors.complimentary.message}</p>}
      </div>
      <div className="flex flex-wrap justify-end gap-2 pt-2">
        <Button type="button" variant="outline" size="sm" onClick={onCancel} disabled={formState.isSubmitting}>
          Cancel
        </Button>
        {onSkip && (
          <Button type="button" variant="ghost" size="sm" onClick={onSkip} disabled={formState.isSubmitting}>
            Skip
          </Button>
        )}
        <Button type="submit" size="sm" disabled={formState.isSubmitting}>
          {submitLabel}
        </Button>
      </div>
    </form>
  )
}
