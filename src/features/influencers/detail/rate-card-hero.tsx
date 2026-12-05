import { BadgeIndianRupee } from 'lucide-react'
import { Card, CardContent } from '@/components/ui/card'
import { formatDate, formatRupees } from '@/lib/format'
import { RATE_FIELDS } from '@/lib/rate-card'
import type { RateCard } from '@/types'

/**
 * The rate card, large and first on a brand specialist's profile: per reel, per post, per story in ₹, then what is
 * complimentary with them.
 */
export function RateCardHero({ rateCard }: { rateCard: RateCard | null }) {
  const hasAny = !!rateCard && (RATE_FIELDS.some(({ key }) => rateCard[key] != null) || !!rateCard.complimentary)
  return (
    <Card aria-label="Rate card" data-testid="rate-card-hero">
      <CardContent className="space-y-space-md">
        <div className="flex items-center gap-2">
          <BadgeIndianRupee className="size-5 text-on-tertiary-container" strokeWidth={1.75} />
          <h2 className="text-h3 font-semibold tracking-tight text-primary">Rate card</h2>
          {rateCard && <span className="ml-auto text-small text-muted-foreground">Updated {formatDate(rateCard.updated_at)}</span>}
        </div>
        {hasAny ? (
          <>
            <dl className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              {RATE_FIELDS.map(({ key, label }) => (
                <div key={key} className="rounded-2xl bg-surface-container-low/60 p-space-md">
                  <dt className="text-small tracking-wider text-muted-foreground uppercase">{label}</dt>
                  <dd className="mt-1 text-h2 font-semibold tracking-tight text-primary tabular-nums">{formatRupees(rateCard[key])}</dd>
                </div>
              ))}
            </dl>
            <div>
              <p className="text-small tracking-wider text-muted-foreground uppercase">Complimentary</p>
              <p className="text-body text-on-surface">{rateCard.complimentary ?? '—'}</p>
            </div>
          </>
        ) : (
          <p className="text-body text-muted-foreground">No rate card on file for this creator.</p>
        )}
      </CardContent>
    </Card>
  )
}
