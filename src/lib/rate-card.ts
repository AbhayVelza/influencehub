import type { RateCardInput } from '@/types'

export type RateKey = 'per_reel' | 'per_post' | 'per_story'

/** The three rates, in the order they are asked and shown. */
export const RATE_FIELDS: { key: RateKey; label: string; placeholder: string }[] = [
  { key: 'per_reel', label: 'Per reel', placeholder: 'Per reel (₹)' },
  { key: 'per_post', label: 'Per post', placeholder: 'Per post (₹)' },
  { key: 'per_story', label: 'Per story', placeholder: 'Per story (₹)' },
]

export const COMPLIMENTARY_PLACEHOLDER = 'What’s complimentary with this rate'
export const MAX_RATE = 1_000_000_000
export const MAX_COMPLIMENTARY_LENGTH = 500

/** The Onboarded rule: at least one of the three rates is given (0 counts as given). */
export function hasRate(card: Partial<Pick<RateCardInput, RateKey>> | null | undefined): boolean {
  return !!card && RATE_FIELDS.some(({ key }) => card[key] != null)
}
