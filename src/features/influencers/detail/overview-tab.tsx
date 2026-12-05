import { zodResolver } from '@hookform/resolvers/zod'
import { Pencil, Plus, X } from 'lucide-react'
import { useState, type FormEvent, type ReactNode } from 'react'
import { useForm } from 'react-hook-form'
import { toast } from 'sonner'
import { DateTimeInput } from '@/components/common/date-input'
import { EmailValue } from '@/components/common/email-value'
import { InlineSelectField, InlineTextField } from '@/components/common/inline-field'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useCategories } from '@/hooks/use-categories'
import { useCan } from '@/hooks/use-me'
import { useSetFollowUp } from '@/features/calls/queries'
import { formatDate, formatRupees, parseDateTimeInput, todayKey } from '@/lib/format'
import { RATE_FIELDS } from '@/lib/rate-card'
import { addressWithFollowUpSchema, fieldSchemas, validateField } from '@/lib/schemas'
import { getErrorMessage } from '@/services'
import type { Address, Influencer, InfluencerUpdate, OnboardingChecklist } from '@/types'
import { useUpdateInfluencer } from '../detail-queries'
import { RateCardForm } from '../rate-card/rate-card-form'

function Section({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) {
  return (
    <Card className="gap-4 [--card-spacing:--spacing(5)]">
      <CardHeader className="flex min-h-7 flex-row items-center justify-between">
        <CardTitle>{title}</CardTitle>
        {action}
      </CardHeader>
      <CardContent>{children}</CardContent>
    </Card>
  )
}

const ADDRESS_FIELDS = [
  { name: 'line1', label: 'Line 1', span: 2 },
  { name: 'line2', label: 'Line 2 (optional)', span: 2 },
  { name: 'city', label: 'City', span: 1 },
  { name: 'state', label: 'State', span: 1 },
  { name: 'postal_code', label: 'Postal code', span: 1 },
  { name: 'country', label: 'Country', span: 1 },
] as const

function AddressEditor({
  influencerId,
  address,
  onSave,
  onCancel,
}: {
  influencerId: string
  address: Address | null
  onSave: (address: Address) => Promise<unknown>
  onCancel: () => void
}) {
  const form = useForm({
    resolver: zodResolver(addressWithFollowUpSchema),
    defaultValues: {
      ...(address
        ? { ...address, line2: address.line2 ?? '' }
        : { line1: '', line2: '', city: '', state: '', postal_code: '', country: 'India' }),
      follow_up: '',
    },
  })
  const { register, handleSubmit, setValue, setError, formState } = form
  const setFollowUp = useSetFollowUp(influencerId)
  // Admins don't log calls, so no follow-up either.
  const canFollowUp = useCan('call:log')

  const onSubmit = handleSubmit(async ({ follow_up, ...values }) => {
    // The follow-up first: a taken time slot keeps the form open without saving half of it.
    const followUpDate = follow_up.trim() ? parseDateTimeInput(follow_up) : null
    if (followUpDate) {
      try {
        await setFollowUp.mutateAsync({ follow_up_date: followUpDate, notes: 'Follow-up set while adding the address' })
      } catch (err) {
        setError('follow_up', { message: getErrorMessage(err) }, { shouldFocus: true })
        return
      }
    }
    try {
      await onSave(values)
      if (followUpDate) toast.success('Address saved and follow-up set')
    } catch (err) {
      toast.error('Couldn’t save the address', { description: getErrorMessage(err) })
    }
  })

  return (
    <form onSubmit={onSubmit} className="grid grid-cols-1 gap-3 sm:grid-cols-2" noValidate aria-label="Edit address">
      {ADDRESS_FIELDS.map(({ name, label, span }) => (
        <div key={name} className={span === 2 ? 'grid gap-1 sm:col-span-2' : 'grid gap-1'}>
          <Label htmlFor={`addr-${name}`} className="text-small tracking-wider text-muted-foreground uppercase">
            {label}
          </Label>
          <Input id={`addr-${name}`} aria-invalid={!!formState.errors[name]} {...register(name)} />
          {formState.errors[name] && <p className="text-small text-error">{formState.errors[name]?.message}</p>}
        </div>
      ))}
      {canFollowUp && (
        <div className="grid gap-1 sm:col-span-2">
          <Label htmlFor="addr-follow-up" className="text-small tracking-wider text-muted-foreground uppercase">
            Follow up on (optional) · IST
          </Label>
          <DateTimeInput
            id="addr-follow-up"
            aria-invalid={!!formState.errors.follow_up}
            minDay={todayKey()}
            onPick={(text) => setValue('follow_up', text, { shouldValidate: true, shouldDirty: true })}
            {...register('follow_up')}
          />
          {formState.errors.follow_up && <p className="text-small text-error">{formState.errors.follow_up.message}</p>}
        </div>
      )}
      <div className="flex justify-end gap-2 pt-2 sm:col-span-2">
        <Button type="button" variant="outline" size="sm" onClick={onCancel}>
          Cancel
        </Button>
        <Button type="submit" size="sm" disabled={formState.isSubmitting}>
          Save address
        </Button>
      </div>
    </form>
  )
}

function TagsEditor({
  tags,
  disabled,
  onChange,
}: {
  tags: string[]
  disabled: boolean
  onChange: (tags: string[]) => Promise<unknown>
}) {
  const [draft, setDraft] = useState('')
  const [error, setError] = useState<string | null>(null)

  const add = async (event: FormEvent) => {
    event.preventDefault()
    const result = validateField(fieldSchemas.tag, draft)
    if (!result.ok) return setError(result.error)
    if (tags.includes(result.value)) return setError('Already tagged')
    try {
      await onChange([...tags, result.value])
      setDraft('')
      setError(null)
    } catch (err) {
      setError(getErrorMessage(err))
    }
  }

  return (
    <div className="space-y-2">
      <ul className="flex flex-wrap gap-1.5" aria-label="Tags">
        {tags.length === 0 && <li className="text-body text-muted-foreground">No tags yet</li>}
        {tags.map((tag) => (
          <li key={tag} className="inline-flex h-6 items-center gap-1 rounded-full bg-tertiary-fixed/40 pr-0.5 pl-2.5 text-small font-medium text-on-surface">
            {tag}
            {!disabled && (
              <button
                type="button"
                className="flex size-5 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-surface-container-lowest hover:text-primary"
                aria-label={`Remove tag ${tag}`}
                onClick={() => onChange(tags.filter((t) => t !== tag)).catch((err) => setError(getErrorMessage(err)))}
              >
                <X className="size-3" />
              </button>
            )}
          </li>
        ))}
      </ul>
      {!disabled && (
        <form onSubmit={add} className="flex gap-2">
          <Input
            value={draft}
            onChange={(e) => {
              setDraft(e.target.value)
              setError(null)
            }}
            placeholder="Add a tag"
            aria-label="New tag"
            aria-invalid={!!error}
            className="h-8 max-w-48 text-small"
          />
          <Button type="submit" variant="outline" size="sm" disabled={!draft.trim()}>
            <Plus />
            Add
          </Button>
        </form>
      )}
      {error && <p className="text-small text-error">{error}</p>}
    </div>
  )
}

const CHECKLIST: { key: keyof OnboardingChecklist; label: string }[] = [
  { key: 'called', label: 'Called' },
  { key: 'agreement_signed', label: 'Agreement signed' },
  { key: 'insights_received', label: 'Insights received' },
  { key: 'address_collected', label: 'Address collected' },
  { key: 'ig_connected', label: 'Instagram connected' },
]

export function OverviewTab({ influencer }: { influencer: Influencer }) {
  const update = useUpdateInfluencer(influencer.id)
  const canEdit = useCan('influencer:edit')
  // The checklist tracks calls and documents, which Brand Specialists don't see.
  const crm = useCan('crm:access')
  const categories = useCategories()
  const [editingAddress, setEditingAddress] = useState(false)
  const [editingRate, setEditingRate] = useState(false)

  const save = (body: InfluencerUpdate) => update.mutateAsync(body)
  const categoryOptions = (categories.data?.items ?? [])
    .filter((c) => c.is_active || c.name === influencer.category)
    .map((c) => ({ value: c.name, label: c.name }))
  const done = CHECKLIST.filter((c) => influencer.onboarding_checklist[c.key]).length
  const address = influencer.address
  const rateCard = influencer.rate_card
  const hasRates = !!rateCard && RATE_FIELDS.some(({ key }) => rateCard[key] != null)

  return (
    <div className="grid gap-gutter-sm md:grid-cols-2 xl:grid-cols-3">
      <Section title="Contact">
        <dl>
          <InlineTextField label="Name" value={influencer.name} schema={fieldSchemas.name} onSave={(name) => save({ name })} disabled={!canEdit} />
          {crm && (
            <>
            <InlineTextField
              label="Phone"
              inputType="tel"
              value={influencer.phone}
              placeholder="Add phone"
              schema={fieldSchemas.phone}
              onSave={(phone) => save({ phone })}
              disabled={!canEdit}
              render={(v) => (
                <a href={`tel:${v}`} className="hover:underline">
                  {v}
                </a>
              )}
            />
            <InlineTextField
              label="Email"
              inputType="text"
              value={influencer.email}
              placeholder="Add email"
              schema={fieldSchemas.email}
              onSave={(email) => save({ email })}
              disabled={!canEdit}
              render={(v) => <EmailValue value={v} />}
            />
            </>
          )}
          <InlineSelectField
            label="Category"
            value={influencer.category}
            options={categoryOptions}
            schema={fieldSchemas.category}
            onSave={(category) => save({ category })}
            disabled={!canEdit}
          />
        </dl>
      </Section>

      <Section title="Location">
        <dl>
          <InlineTextField label="City" value={influencer.city} placeholder="Add city" schema={fieldSchemas.city} onSave={(city) => save({ city })} disabled={!canEdit} />
          <InlineTextField label="State" value={influencer.state} placeholder="Add state" schema={fieldSchemas.state} onSave={(state) => save({ state })} disabled={!canEdit} />
          <InlineTextField
            label="Country"
            value={influencer.country}
            placeholder="Add country"
            schema={fieldSchemas.country}
            onSave={(country) => save({ country })}
            disabled={!canEdit}
          />
        </dl>
      </Section>

      <Section
        title="Shipping address"
        action={
          canEdit &&
          !editingAddress && (
            <Button variant="link" size="xs" className="px-1" onClick={() => setEditingAddress(true)}>
              <Pencil />
              {address ? 'Edit' : 'Add'}
            </Button>
          )
        }
      >
        {editingAddress ? (
          <AddressEditor
            influencerId={influencer.id}
            address={address}
            onCancel={() => setEditingAddress(false)}
            onSave={async (next) => {
              await save({ address: next })
              setEditingAddress(false)
              toast.success('Address saved')
            }}
          />
        ) : address ? (
          <address className="text-body leading-relaxed text-on-surface not-italic">
            {address.line1}
            {address.line2 && (
              <>
                <br />
                {address.line2}
              </>
            )}
            <br />
            {address.city}, {address.state} {address.postal_code}
            <br />
            {address.country}
          </address>
        ) : (
          <p className="text-body text-muted-foreground">No address yet. Needed before sending a Welcome Kit.</p>
        )}
      </Section>

      {/* A brand specialist's rate card is the big one at the top of the profile. */}
      {crm && (
        <Section
          title="Rate card"
          action={
            canEdit &&
            !editingRate && (
              <Button variant="link" size="xs" className="px-1" onClick={() => setEditingRate(true)}>
                <Pencil />
                {rateCard ? 'Edit' : 'Add'}
              </Button>
            )
          }
        >
          {editingRate ? (
            <RateCardForm
              card={rateCard}
              required={false}
              submitLabel="Save rate card"
              onCancel={() => setEditingRate(false)}
              onSubmit={async (input) => {
                await save({ rate_card: input })
                setEditingRate(false)
                toast.success('Rate card saved')
              }}
            />
          ) : rateCard && (hasRates || rateCard.complimentary) ? (
            <div className="grid gap-3">
              <dl className="grid grid-cols-3 gap-3">
                {RATE_FIELDS.map(({ key, label }) => (
                  <div key={key}>
                    <dt className="text-small tracking-wider text-muted-foreground uppercase">{label}</dt>
                    <dd className="text-body font-medium text-on-surface">{formatRupees(rateCard[key])}</dd>
                  </div>
                ))}
              </dl>
              <div>
                <p className="text-small tracking-wider text-muted-foreground uppercase">Complimentary</p>
                <p className="text-body text-on-surface">{rateCard.complimentary ?? '—'}</p>
              </div>
              <p className="text-small text-muted-foreground">Updated {formatDate(rateCard.updated_at)}</p>
            </div>
          ) : (
            <p className="text-body text-muted-foreground">No rate card yet. Asked when they move to Onboarded.</p>
          )}
        </Section>
      )}

      {crm && (
      <Section title={`Onboarding checklist · ${done}/${CHECKLIST.length}`}>
        <ul className="divide-y divide-surface-container overflow-hidden rounded-xl bg-surface-container-low/50">
          {CHECKLIST.map(({ key, label }) => (
            <li key={key}>
              <label className="flex items-center gap-2.5 px-3 py-2.5 text-body text-on-surface">
                <Checkbox
                  checked={influencer.onboarding_checklist[key]}
                  disabled={!canEdit || update.isPending}
                  onCheckedChange={(value) =>
                    save({ onboarding_checklist: { ...influencer.onboarding_checklist, [key]: !!value } }).catch((err) =>
                      toast.error('Couldn’t update the checklist', { description: getErrorMessage(err) }),
                    )
                  }
                />
                {label}
              </label>
            </li>
          ))}
        </ul>
      </Section>
      )}

      <Section title="Tags">
        <TagsEditor tags={influencer.tags} disabled={!canEdit} onChange={(tags) => save({ tags })} />
      </Section>

      <Section title="Notes">
        <dl>
          <InlineTextField
            label="Notes"
            className="grid-cols-1 [&>dt]:sr-only"
            multiline
            value={influencer.notes}
            placeholder="Add notes"
            schema={fieldSchemas.notes}
            onSave={(notes) => save({ notes })}
            disabled={!canEdit}
          />
        </dl>
      </Section>
    </div>
  )
}
