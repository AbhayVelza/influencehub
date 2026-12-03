import { z } from 'zod'
import { PROTOTYPE } from '@/lib/mode'
import { ALL_STAGES, CALL_OUTCOMES, DEFAULT_COUNTRY_CODE, PACKAGE_STATUSES, MIN_PASSWORD_LENGTH, MAX_PASSWORD_LENGTH } from '@/lib/constants'
import { parseCompactNumber, parseDateInput, parseDateTimeInput } from '@/lib/format'
import { normalizeHandle, PLATFORMS } from '@/lib/platforms'
import { hasRate, MAX_COMPLIMENTARY_LENGTH, MAX_RATE } from '@/lib/rate-card'
import type { Platform } from '@/types'

// Validation shared by every form and inline edit, so a value accepted in one place is accepted everywhere.

const E164 = /^\+[1-9]\d{7,14}$/
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

/** True when the value is a real email address (the Email field may also hold a note like "managed by @agency"). */
export function isEmailAddress(value: string | null | undefined): value is string {
  return !!value && EMAIL.test(value.trim())
}

/** Email field: real addresses are trimmed + lowercased; anything else (e.g. "managed by @iplixmedia") is kept as typed. Empty → null. */
export function normalizeEmailField(value: string | null | undefined): string | null {
  const v = value?.trim() ?? ''
  if (!v) return null
  return EMAIL.test(v) ? v.toLowerCase() : v
}

/** "98765 43210" → "+919876543210"; keeps an explicit country code. Empty → null. */
export function normalizePhone(value: string | null | undefined): string | null {
  if (!value) return null
  const compact = value.replace(/[\s()-]/g, '')
  if (!compact) return null
  return compact.startsWith('+') ? compact : `${DEFAULT_COUNTRY_CODE}${compact.replace(/^0+/, '')}`
}

export { normalizeHandle }

/** A handle for one platform (its profile URLs are unpacked too). */
export const handleSchema = (platform?: Platform) =>
  z
    .string()
    .transform((v) => normalizeHandle(v, platform))
    .pipe(z.string().min(1, 'Enter a handle or profile link'))

/** Optional count typed as 12000, 12k or 1.2m; empty → null. */
export const countField = z
  .string()
  .trim()
  .refine((v) => v === '' || parseCompactNumber(v) !== undefined, 'Use a number like 12000, 12k or 1.2m')
  .transform((v) => (v ? parseCompactNumber(v)! : null))

/** Influencer text fields: trimmed, no length limit (empty becomes null). */
const freeText = z
  .string()
  .trim()
  .transform((v) => v || null)

/** Trimmed text; empty becomes null. */
const optionalText = (max: number, label: string) =>
  z
    .string()
    .trim()
    .max(max, `${label} must be at most ${max} characters`)
    .transform((v) => v || null)

const requiredText = (max: number, label: string) =>
  z.string().trim().min(1, `${label} is required`).max(max, `${label} must be at most ${max} characters`)

export const fieldSchemas = {
  name: z.string().trim().min(1, 'Name is required'),
  category: z.string().trim().min(1, 'Category is required'),
  handle: handleSchema(),
  phone: z
    .string()
    // A number becomes +91…; anything else (two numbers, "via manager") is kept as typed.
    .transform((v) => {
      const phone = normalizePhone(v)
      return phone === null || E164.test(phone) ? phone : v.trim()
    }),
  // An address or a contact note ("managed by @iplixmedia"); see normalizeEmailField.
  email: z
    .string()
    .trim()
    .transform(normalizeEmailField),
  city: freeText,
  state: freeText,
  country: freeText,
  notes: freeText,
  tag: z
    .string()
    .trim()
    .toLowerCase()
    .min(1, 'Tag can’t be empty'),
}

// ---------------------------------------------------------------------------
// Add influencer

/** Owner select: "" means unassigned. */
const ownerField = z.string().transform((v) => v || null)

/** Details the user adds on top of a looked-up profile (and the core of the manual form). */
export const influencerDetailsSchema = z.object({
  name: fieldSchemas.name,
  category: fieldSchemas.category,
  phone: fieldSchemas.phone,
  email: fieldSchemas.email,
  city: fieldSchemas.city,
  state: fieldSchemas.state,
  country: fieldSchemas.country,
  assigned_to: ownerField,
})

export type InfluencerDetailsInput = z.input<typeof influencerDetailsSchema>

/** One account row in the manual form / Add account dialog. */
export const accountInputSchema = z
  .object({
    platform: z.enum(PLATFORMS as [Platform, ...Platform[]]),
    handle: z.string(),
    /** Followers / subscribers / page followers, typed in (optional). */
    audience: countField,
    /** Personal Instagram / Facebook profile: can't be looked up, so it's manual. */
    personal: z.boolean(),
  })
  .transform((v, ctx) => {
    const handle = handleSchema(v.platform).safeParse(v.handle)
    if (!handle.success) {
      ctx.addIssue({ code: 'custom', path: ['handle'], message: handle.error.issues[0]?.message ?? 'Invalid handle' })
      return z.NEVER
    }
    return { ...v, handle: handle.data }
  })

export type AccountInput = z.input<typeof accountInputSchema>

export const manualInfluencerSchema = influencerDetailsSchema.extend({
  accounts: z
    .array(accountInputSchema)
    .min(1, 'Add at least one account')
    .superRefine((accounts, ctx) => {
      const seen = new Set<string>()
      accounts.forEach((a, i) => {
        const key = `${a.platform}:${a.handle}`
        if (seen.has(key)) ctx.addIssue({ code: 'custom', path: [i, 'handle'], message: 'Same account twice' })
        seen.add(key)
      })
    }),
  notes: fieldSchemas.notes,
})

export type ManualInfluencerInput = z.input<typeof manualInfluencerSchema>

export const addressSchema = z.object({
  line1: requiredText(200, 'Address line 1'),
  line2: optionalText(200, 'Address line 2'),
  city: requiredText(80, 'City'),
  state: requiredText(80, 'State'),
  postal_code: requiredText(12, 'Postal code'),
  country: requiredText(80, 'Country'),
})

/** The address form with its optional "Follow up on" (dd/MM/yyyy, hh:mm a, Asia/Kolkata; in the future). */
export const addressWithFollowUpSchema = addressSchema.extend({ follow_up: z.string() }).superRefine((value, ctx) => {
  if (!value.follow_up.trim()) return
  const iso = parseDateTimeInput(value.follow_up)
  if (!iso) ctx.addIssue({ code: 'custom', path: ['follow_up'], message: 'Enter a valid date and time, like 31/10/2026, 05:00 PM' })
  else if (Date.parse(iso) < Date.now()) ctx.addIssue({ code: 'custom', path: ['follow_up'], message: 'Pick a time in the future' })
})

// ---------------------------------------------------------------------------
// Calls

export const callLogSchema = z
  .object({
    // A string (not an enum) so the form can start with nothing chosen.
    outcome: z.string().refine((v) => (CALL_OUTCOMES as string[]).includes(v), 'Choose an outcome'),
    notes: optionalText(1000, 'Notes'),
    /** Typed as dd/MM/yyyy, hh:mm a, interpreted in Asia/Kolkata. */
    follow_up: z.string(),
    move_to_contacted: z.boolean(),
  })
  .superRefine((value, ctx) => {
    if (value.outcome === 'call_back' && !value.follow_up) {
      ctx.addIssue({ code: 'custom', path: ['follow_up'], message: 'Pick when to call back' })
    }
    if (value.follow_up) {
      const iso = parseDateTimeInput(value.follow_up)
      if (!iso) ctx.addIssue({ code: 'custom', path: ['follow_up'], message: 'Enter a valid date and time, like 31/10/2026, 05:00 PM' })
      else if (Date.parse(iso) < Date.now()) {
        ctx.addIssue({ code: 'custom', path: ['follow_up'], message: 'Pick a time in the future' })
      }
    }
  })

export type CallLogFormInput = z.input<typeof callLogSchema>

// ---------------------------------------------------------------------------
// Packages

const SHIPPED = new Set(['sent', 'in_transit', 'delivered', 'returned'])

export const packageSchema = z
  .object({
    items: z
      .array(
        z.object({
          name: requiredText(120, 'Item name'),
          qty: z.coerce.number<string | number>().int('Whole numbers only').min(1, 'At least 1').max(999, 'At most 999'),
        }),
      )
      .min(1, 'Add at least one item'),
    address: addressSchema,
    courier: optionalText(60, 'Courier'),
    tracking_number: optionalText(60, 'Tracking number'),
    status: z.enum(PACKAGE_STATUSES as [string, ...string[]]),
  })
  .superRefine((value, ctx) => {
    if (!SHIPPED.has(value.status)) return
    if (!value.courier) ctx.addIssue({ code: 'custom', path: ['courier'], message: 'Courier is required once shipped' })
    if (!value.tracking_number) {
      ctx.addIssue({ code: 'custom', path: ['tracking_number'], message: 'Tracking number is required once shipped' })
    }
  })

export type PackageFormInput = z.input<typeof packageSchema>

// ---------------------------------------------------------------------------
// Documents

const isDay = (v: string) => /^\d{4}-\d{2}-\d{2}$/.test(v)

/** A required date typed as dd/MM/yyyy; the output is yyyy-MM-dd. */
export const dateField = (label: string) =>
  z
    .string()
    .trim()
    .min(1, `${label} is required`)
    .refine((v) => v === '' || parseDateInput(v) !== null, 'Use dd/MM/yyyy, like 28/10/2026')
    .transform((v) => parseDateInput(v) ?? v)

/** An optional date typed as dd/MM/yyyy; empty becomes null. */
export const optionalDateField = z
  .string()
  .trim()
  .refine((v) => v === '' || parseDateInput(v) !== null, 'Use dd/MM/yyyy, like 28/10/2026')
  .transform((v) => (v ? parseDateInput(v) : null))

export const insightsFormSchema = z
  .object({
    title: requiredText(120, 'Title'),
    period_start: dateField('Period start'),
    period_end: dateField('Period end'),
    /** "" = not tied to one platform. */
    platform: z.string().transform((v) => (v ? (v as Platform) : null)),
    notes: optionalText(1000, 'Notes'),
  })
  .superRefine((v, ctx) => {
    if (isDay(v.period_start) && isDay(v.period_end) && v.period_start > v.period_end) {
      ctx.addIssue({ code: 'custom', path: ['period_end'], message: 'The period must end on or after it starts' })
    }
  })

export type InsightsFormInput = z.input<typeof insightsFormSchema>

export const agreementFormSchema = z
  .object({
    title: requiredText(120, 'Title'),
    signed_on: dateField('Signed on'),
    valid_until: optionalDateField,
    notes: optionalText(1000, 'Notes'),
  })
  .superRefine((v, ctx) => {
    if (v.valid_until && isDay(v.signed_on) && v.valid_until < v.signed_on) {
      ctx.addIssue({ code: 'custom', path: ['valid_until'], message: '“Valid until” must be on or after the signing date' })
    }
  })

export type AgreementFormInput = z.input<typeof agreementFormSchema>

// ---------------------------------------------------------------------------
// Settings

const emailField = z
  .string()
  .trim()
  .toLowerCase()
  .min(1, 'Email is required')
  .refine((v) => EMAIL.test(v), 'Enter a valid email address')

export const memberLocationSchema = z
  .string()
  .trim()
  .max(80, 'Location must be at most 80 characters')
  .nullable()
  .optional()
  .transform((v) => (v && v.trim() ? v.trim() : null))
const newPassword = (label: string) =>
  z
    .string()
    .min(1, `${label} is required`)
    .min(MIN_PASSWORD_LENGTH, `Use at least ${MIN_PASSWORD_LENGTH} characters`)
    .max(MAX_PASSWORD_LENGTH, `Use at most ${MAX_PASSWORD_LENGTH} characters`)


/** Settings > Team "Add a team member". Server mode: the admin sets an initial password (prototype has no sign-in). */
export const teamMemberCreateSchema = z.object({
  name: requiredText(100, 'Name'),
  email: emailField,
  role: z.enum(['admin', 'manager', 'executive', 'brand_specialist']),
  location: memberLocationSchema,
  password: PROTOTYPE ? z.string().optional() : newPassword('Initial password'),
})

export type TeamMemberCreateInput = z.input<typeof teamMemberCreateSchema>

// ---------------------------------------------------------------------------
// Sign-in and passwords (server mode)

export const loginSchema = z.object({
  email: emailField,
  password: z.string().min(1, 'Password is required'),
})

export type LoginInput = z.input<typeof loginSchema>

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, 'Current password is required'),
    newPassword: newPassword('New password'),
    confirmPassword: z.string().min(1, 'Confirm the new password'),
  })
  .refine((v) => v.confirmPassword === v.newPassword, { path: ['confirmPassword'], message: 'Passwords don’t match' })
  .refine((v) => !v.newPassword || v.newPassword !== v.currentPassword, {
    path: ['newPassword'],
    message: 'Choose a password different from the current one',
  })

export type ChangePasswordInput = z.input<typeof changePasswordSchema>

/** An admin sets a member's password (Settings > Team). */
export const setPasswordSchema = z.object({ password: newPassword('New password') })

// ---------------------------------------------------------------------------
// Rate card

const rupees = z.number().int('Enter whole rupees').min(0, 'A rate can’t be negative').max(MAX_RATE, 'That rate is too large')
const complimentaryText = z
  .string()
  .trim()
  .max(MAX_COMPLIMENTARY_LENGTH, `At most ${MAX_COMPLIMENTARY_LENGTH} characters`)
  .transform((v) => v || null)

/** A rate as typed: "12000", "₹12,000" or empty (null). */
const rateText = z
  .string()
  .trim()
  .transform((v) => v.replace(/[₹,\s]/g, ''))
  .refine((v) => v === '' || /^\d+$/.test(v), 'Enter whole rupees, like 12000')
  .transform((v) => (v === '' ? null : Number(v)))
  .pipe(rupees.nullable())

/** The data layer's rate card (PATCH /influencers/:id): numbers or null, each field optional. */
export const rateCardInputSchema = z.object({
  per_reel: rupees.nullish().transform((v) => v ?? null),
  per_post: rupees.nullish().transform((v) => v ?? null),
  per_story: rupees.nullish().transform((v) => v ?? null),
  complimentary: complimentaryText.nullish().transform((v) => v ?? null),
})

/** The rate card form (text inputs). */
export const rateCardFormSchema = z.object({
  per_reel: rateText,
  per_post: rateText,
  per_story: rateText,
  complimentary: complimentaryText,
})
export type RateCardFormInput = z.input<typeof rateCardFormSchema>

export const RATE_REQUIRED_MESSAGE = 'Enter at least one rate: per reel, per post or per story'

/** The same form, for the Onboarded step: at least one rate is needed. */
export const rateCardRequiredFormSchema = rateCardFormSchema.refine((v) => hasRate(v), {
  message: RATE_REQUIRED_MESSAGE,
  path: ['per_reel'],
})

// ---------------------------------------------------------------------------
// Stage override

export const overrideSchema = z.object({
  to: z.enum(ALL_STAGES as [string, ...string[]]),
  reason: z.string().trim().min(3, 'Explain why this override is needed').max(500, 'At most 500 characters'),
})

// ---------------------------------------------------------------------------
// Unassigned Pool

export const releaseSchema = z.object({
  reason: z.string().trim().min(3, 'Say why you’re releasing them').max(500, 'At most 500 characters'),
})

/** Empty = off (null); otherwise a whole number in range. */
const optionalLimit = (max: number, label: string) =>
  z
    .string()
    .trim()
    .refine((v) => v === '' || (/^\d+$/.test(v) && Number(v) >= 1 && Number(v) <= max), `${label} must be a whole number from 1 to ${max}`)
    .transform((v) => (v === '' ? null : Number(v)))

export const poolSettingsSchema = z.object({
  claim_limit: optionalLimit(500, 'Claim limit'),
  auto_release_days: optionalLimit(90, 'Days'),
})

export type PoolSettingsInput = z.input<typeof poolSettingsSchema>

/** First error message for a single value, or null when valid. */
export function validateField<T extends z.ZodType>(schema: T, value: unknown): { ok: true; value: z.output<T> } | { ok: false; error: string } {
  const result = schema.safeParse(value)
  return result.success ? { ok: true, value: result.data } : { ok: false, error: result.error.issues[0]?.message ?? 'Invalid value' }
}
