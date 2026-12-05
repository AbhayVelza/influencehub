// Domain types. These mirror the backend data model exactly — keep them in sync.

export type Stage =
  | 'data_gathered'
  | 'contacted'
  | 'onboarded'
  | 'package_sent'
  | 'delivered'
  | 'on_hold'
  | 'rejected'

export type CallOutcome = 'interested' | 'not_interested' | 'call_back' | 'no_answer' | 'wrong_number'

export type PackageStatus = 'preparing' | 'sent' | 'in_transit' | 'delivered' | 'returned'

export type AccountType = 'business' | 'creator' | 'personal' | 'unknown'

export type Platform = 'instagram' | 'youtube' | 'tiktok' | 'facebook' | 'threads' | 'pinterest' | 'linkedin' | 'snapchat'

/**
 * How an account's stats arrive. lookup: we fetch public data (Instagram, YouTube, Threads, Facebook Pages).
 * connect: the creator authorises us via a connect link (TikTok, Pinterest). manual: typed in (LinkedIn,
 * Snapchat, and personal Instagram / Facebook profiles).
 */
export type SyncMethod = 'lookup' | 'connect' | 'manual'

/** Connect-method accounts only. `expired` = a link was sent and lapsed unused. */
export type ConnectStatus = 'not_connected' | 'link_sent' | 'connected' | 'expired'

export type SyncStatus = 'synced' | 'pending' | 'not_synced' | 'error'

export type Role = 'admin' | 'manager' | 'executive' | 'brand_specialist'

export type CategoryName =
  | 'Fashion'
  | 'Beauty'
  | 'Food'
  | 'Tech & Gadgets'
  | 'Travel'
  | 'Fitness & Lifestyle'
  | 'Lifestyle'
  | 'Gaming & Esports'
  | 'Finance'
  | 'Art & Designs'
  | 'Marketing & Business'

/** ISO-8601 timestamp (UTC). Displayed in Asia/Kolkata. */
export type ISODateString = string

export interface Address {
  line1: string
  line2: string | null
  city: string
  state: string
  postal_code: string
  country: string
}

export interface OnboardingChecklist {
  called: boolean
  /** Ticks automatically when an agreement is uploaded. */
  agreement_signed: boolean
  /** Ticks automatically when an insights summary is uploaded. */
  insights_received: boolean
  address_collected: boolean
  ig_connected: boolean
}

// Per-platform stats. Every value is null until synced / entered.
export interface PlatformMetrics {
  instagram: {
    followers: number | null
    following: number | null
    posts: number | null
    /** Percentage, e.g. 3.4 means 3.4%. */
    engagement_rate: number | null
    avg_likes: number | null
    avg_comments: number | null
    account_type: AccountType | null
  }
  youtube: {
    subscribers: number | null
    total_views: number | null
    video_count: number | null
    /** Average views over the last 10 videos. */
    avg_views_recent: number | null
    /** ISO 3166-1 alpha-2, e.g. "IN". */
    channel_country: string | null
  }
  tiktok: { followers: number | null; following: number | null; total_likes: number | null; video_count: number | null }
  facebook: { page_followers: number | null; page_likes: number | null; page_category: string | null }
  threads: { followers: number | null; avg_likes_recent: number | null; avg_replies_recent: number | null }
  pinterest: { followers: number | null; monthly_views: number | null; pin_count: number | null; board_count: number | null }
  linkedin: { followers: number | null; connections: number | null }
  snapchat: { subscribers: number | null }
}

interface SocialAccountBase {
  id: string
  influencer_id: string
  /** Lowercase, no leading @. Unique per platform across the CRM. */
  handle: string
  profile_url: string
  /** Exactly one account per influencer is primary (shown first, used for avatar and "Primary account"). */
  is_primary: boolean
  sync_method: SyncMethod
  /** manual accounts are always `not_synced`; connect accounts sync once connected. */
  sync_status: SyncStatus
  last_synced_at: ISODateString | null
  /** Connect-method accounts only; null otherwise. */
  connect_status: ConnectStatus | null
  connect_link_expires_at: ISODateString | null
  display_name: string | null
  profile_pic_url: string | null
  bio: string | null
  /** Links from the profile (link in bio etc.), used for cross-platform matching. */
  links: string[]
  is_verified: boolean
  created_at: ISODateString
}

export type SocialAccount = { [P in Platform]: SocialAccountBase & { platform: P; metrics: PlatformMetrics[P] } }[Platform]

/** Enough to show and link an account: "@riyastyle on Instagram". */
export interface AccountRef {
  platform: Platform
  handle: string
  profile_url: string
}

export interface Influencer {
  id: string
  name: string
  category: string
  /** E.164, default country code +91. */
  phone: string | null
  email: string | null
  address: Address | null
  city: string | null
  state: string | null
  country: string | null
  /** The primary account's picture. */
  profile_pic_url: string | null
  /** True when any account is verified. */
  is_verified: boolean
  /** Primary first. At least one. */
  accounts: SocialAccount[]
  /** Sum of each account's audience (followers / subscribers / page followers); null when none is known. */
  total_reach: number | null
  stage: Stage
  /** User id. */
  assigned_to: string | null
  tags: string[]
  notes: string | null
  onboarding_checklist: OnboardingChecklist
  /** Derived from the documents; null while the influencer is unassigned (documents are never shown for the pool). */
  documents: DocumentSummary | null
  /** What they charge, asked when they move to Onboarded; null until given. */
  rate_card: RateCard | null
  created_at: ISODateString
  updated_at: ISODateString
}

export interface CallLog {
  id: string
  influencer_id: string
  /** User id. */
  called_by: string
  outcome: CallOutcome
  notes: string | null
  follow_up_date: ISODateString | null
  follow_up_done: boolean
  created_at: ISODateString
}

/**
 * `POST /influencers/{id}/calls` response: the call, plus what its outcome did to the stage (not interested →
 * Rejected; no answer / wrong number → On Hold). Those moves are standard moves only, so they can be refused.
 */
export interface CallLogCreated extends CallLog {
  /** null when the outcome moves nothing (or the creator is already in that stage). */
  stage_change: { to: Stage; moved: boolean; message: string | null } | null
}

export interface PackageItem {
  name: string
  qty: number
}

export interface Package {
  id: string
  influencer_id: string
  items: PackageItem[]
  address: Address
  courier: string | null
  tracking_number: string | null
  status: PackageStatus
  sent_at: ISODateString | null
  delivered_at: ISODateString | null
}

export type ActivityType =
  | 'created'
  | 'updated'
  | 'stage_changed'
  | 'assigned'
  | 'call_logged'
  | 'package_created'
  | 'package_updated'
  /** Payload `{platform, handle, audience}`; actor null (sync job). */
  | 'account_synced'
  /** Payload `{platform, handle}`. */
  | 'account_added'
  /** Payload `{platform, handle, emailed_to}`. */
  | 'connect_link_sent'
  /** On the surviving record. Payload `{merged_id, merged_name}`. */
  | 'merged'
  /** Taken from the Unassigned Pool. Payload `{}`; the actor is the new owner. */
  | 'claimed'
  /** Returned to the pool. Payload `{from, reason, auto?}`; `auto: true` (actor null) for auto-release. */
  | 'released'
  /** Payload `{document_id, type, title}`. */
  | 'document_uploaded'
  /** Soft delete. Payload `{document_id, type, title}`. */
  | 'document_deleted'

export interface Activity {
  id: string
  influencer_id: string
  /** User id, or null for system actions. */
  actor: string | null
  type: ActivityType
  payload: Record<string, unknown>
  created_at: ISODateString
}

/** One account's audience (followers / subscribers / page followers) at a point in time. */
export interface AccountSnapshot {
  audience: number
  captured_at: ISODateString
}

/** One of an account's recent posts, as the platform last returned it (replaced on every sync). */
export interface MediaItem {
  /** Image, or a video's cover; null when the platform withholds it (e.g. copyrighted media). */
  thumbnail: string | null
  permalink: string
  /** Null when the creator hides like counts. */
  likes: number | null
  comments: number | null
  posted_at: ISODateString
}


// ---------------------------------------------------------------------------
// Documents

export type DocumentType = 'insights_summary' | 'agreement'

/** Rates in whole rupees (INR) and what is thrown in free with them. Each field is optional; the Onboarded move needs a rate. */
export interface RateCardInput {
  per_reel: number | null
  per_post: number | null
  per_story: number | null
  /** Free text, e.g. "1 story free with every reel". */
  complimentary: string | null
}

export interface RateCard extends RateCardInput {
  updated_at: ISODateString
  /** User id. */
  updated_by: string
}

/** What an influencer has on file; drives the list's Docs column and the Onboarded rule. */
export interface DocumentSummary {
  /** Insights summaries on file. */
  insights_count: number
  /** A current agreement exists. */
  has_agreement: boolean
}

interface DocumentBase {
  id: string
  influencer_id: string
  title: string
  file_name: string
  /** One of the allowed types (see `src/lib/documents.ts`). */
  content_type: string
  /** Bytes. */
  size: number
  /** User id. */
  uploaded_by: string
  uploaded_at: ISODateString
  notes: string | null
}

/** Many per influencer. `period_*` are calendar dates (yyyy-MM-dd). */
export interface InsightsDocument extends DocumentBase {
  type: 'insights_summary'
  period_start: string
  period_end: string
  platform: Platform | null
}

/** A new upload becomes current; older versions stay as history. `signed_on` / `valid_until` are yyyy-MM-dd. */
export interface AgreementDocument extends DocumentBase {
  type: 'agreement'
  signed_on: string
  valid_until: string | null
  is_current: boolean
}

export type InfluencerDocument = InsightsDocument | AgreementDocument

export type DocumentWithInfluencer = InfluencerDocument & { influencer: InfluencerSummary }

export interface DocumentListParams {
  type?: DocumentType[]
  /** Creator name or handle. */
  q?: string
  uploaded_by?: string[]
  /** Uploaded on or after this IST date (yyyy-MM-dd). */
  uploaded_from?: string
  /** Uploaded on or before this IST date (yyyy-MM-dd). */
  uploaded_to?: string
  page?: number
  page_size?: number
}

export interface DocumentPresignRequest {
  influencer_id: string
  type: DocumentType
  file_name: string
  content_type: string
  size: number
}

export interface DocumentPresignResponse {
  upload_url: string
  key: string
}

/** Metadata for the uploaded file (`key` from the presign step). The file's name, type and size come from the presign. */
export type DocumentCreate = { key: string; title: string; notes?: string | null } & (
  | { type: 'insights_summary'; period_start: string; period_end: string; platform?: Platform | null }
  | { type: 'agreement'; signed_on: string; valid_until?: string | null }
)

export interface DocumentDownload {
  /** Short-lived URL (presigned in production). */
  url: string
}


export interface User {
  id: string
  name: string
  email: string
  role: Role
  /** Where they work (city / office), free text. */
  location: string | null
  is_active: boolean
  created_at: ISODateString
  /** Set when an admin deletes a deactivated member: hidden from the team list, kept so history still shows their name. */
  deleted_at?: ISODateString | null
}

export interface Category {
  id: string
  name: string
  is_active: boolean
  /** Influencers currently in this category (a category in use can't be deleted). */
  influencer_count: number
}

// ---------------------------------------------------------------------------
// API envelopes

export interface Paginated<T> {
  items: T[]
  total: number
  page: number
  page_size: number
}

export interface ApiErrorBody {
  error: { code: string; message: string }
}

/** Compact influencer reference embedded in call / package / activity rows. */
export interface InfluencerSummary {
  id: string
  name: string
  primary_account: AccountRef | null
  profile_pic_url: string | null
  phone: string | null
  stage: Stage
  assigned_to: string | null
}

export interface CallLogWithInfluencer extends CallLog {
  influencer: InfluencerSummary
}

export interface PackageWithInfluencer extends Package {
  influencer: InfluencerSummary
}

export interface ActivityWithInfluencer extends Activity {
  influencer: InfluencerSummary
}

// ---------------------------------------------------------------------------
// Request params / bodies

/**
 * `instagram_followers` = the Instagram account's followers (the primary one if it's on Instagram, else the largest).
 * `followers` = the largest audience among the accounts on the `platform[]` filter (any account when none is set).
 * `per_reel` / `per_post` / `per_story` = the rate card's rates (creators without one sort last).
 */
export type InfluencerSortKey =
  | 'name'
  | 'total_reach'
  | 'instagram_followers'
  | 'followers'
  | 'per_reel'
  | 'per_post'
  | 'per_story'
  | 'city'
  | 'stage'
  | 'created_at'
  | 'updated_at'

/** `total_reach` ascending, `-total_reach` descending. */
export type InfluencerSort = InfluencerSortKey | `-${InfluencerSortKey}`

export interface InfluencerFilters {
  q?: string
  category?: string[]
  country?: string[]
  state?: string[]
  city?: string[]
  stage?: Stage[]
  assigned_to?: string[]
  /** Has an account on any of these platforms. */
  platform?: Platform[]
  /** Total reach range. */
  reach_min?: number
  reach_max?: number
  /**
   * Followers range of one account: an account on any selected `platform` (any account when none is selected)
   * whose audience (followers / subscribers / page followers) is within it. Unknown audiences never match.
   */
  followers_min?: number
  followers_max?: number
  /** Rate card: "Per reel up to ₹X" etc. Creators without that rate on file never match. */
  per_reel_max?: number
  per_post_max?: number
  per_story_max?: number
  /** Has / lacks a current agreement. Influencers in the pool (no documents shown) match neither. */
  agreement?: 'signed' | 'missing'
  /** Has / lacks an insights summary. */
  insights?: 'received' | 'missing'
}

export interface InfluencerListParams extends InfluencerFilters {
  sort?: InfluencerSort
  page?: number
  page_size?: number
}

export interface FilterOption {
  value: string
  label: string
  count: number
}

/**
 * Options for the filter bar. Request: the same filters as `GET /influencers` (no sort / paging). Each `count` is
 * faceted: influencers matching every active filter except the option's own facet, so it is what ticking that option
 * would show (a facet's selected values never hide its other options). Option lists only depend on the hierarchy.
 */
export interface FilterOptions {
  categories: FilterOption[]
  countries: FilterOption[]
  /** Those of the selected `country` values (all when none). Zero-count states stay listed. */
  states: FilterOption[]
  /** Those of the selected `country` + `state` values. Zero-count cities stay listed. */
  cities: FilterOption[]
  stages: FilterOption[]
  assigned_to: FilterOption[]
  platforms: FilterOption[]
  /** `signed` / `missing`. Influencers without documents (the pool) count in neither. */
  agreement: FilterOption[]
  /** `received` / `missing`. */
  insights: FilterOption[]
}

/** A new account. Lookup data (from POST /lookup) can be passed through so it's saved as synced. */
export interface AccountCreate {
  platform: Platform
  handle: string
  /** Only `manual`, to keep a lookup platform's personal profile out of syncing. Defaults by platform. */
  sync_method?: 'manual'
  metrics?: Partial<PlatformMetrics[Platform]>
  display_name?: string | null
  profile_pic_url?: string | null
  bio?: string | null
  links?: string[]
  is_verified?: boolean
  /** From Look up, with `metrics`: the posts it fetched become the account's recent posts once it is saved. */
  recent_posts?: MediaItem[]
}

export type InfluencerCreate = Pick<Influencer, 'name' | 'category'> &
  Partial<Pick<Influencer, 'phone' | 'email' | 'address' | 'city' | 'state' | 'country' | 'assigned_to' | 'tags' | 'notes'>> & {
    /** At least one; the first is primary. */
    accounts: AccountCreate[]
  }

export type InfluencerUpdate = Partial<
  Omit<
    Influencer,
    | 'id'
    | 'stage'
    | 'created_at'
    | 'updated_at'
    | 'accounts'
    | 'total_reach'
    | 'is_verified'
    | 'profile_pic_url'
    | 'documents'
    | 'rate_card'
  >
> & {
  /** null clears the rate card; updated_at / updated_by are set by the server. */
  rate_card?: Partial<RateCardInput> | null
}

/** Manual accounts only: type the stats in. */
export interface AccountUpdate {
  metrics?: Partial<PlatformMetrics[Platform]>
  /** 'lookup': a manual account switches to auto-sync (its platform must be connected, see GET /integrations). */
  sync_method?: 'lookup'
}

/** GET /integrations: what the API server is connected to right now. */
export interface Integrations {
  /** Platforms whose public profiles can be looked up and synced. */
  profile_lookup: Platform[]
}

export interface ConnectLinkRequest {
  /** Also email the link to the influencer's email address. */
  send_email?: boolean
}

export interface ConnectLinkResponse {
  url: string
  expires_at: ISODateString
  /** The address it was emailed to, when `send_email` was set. */
  emailed_to: string | null
}

/**
 * Why a handle can't be added. `exists`: in the CRM and visible to you. `in_pool`: unassigned (claimable).
 * `assigned_to_other`: owned by a teammate an executive can't see (no id is returned).
 */
export type HandleConflict = 'exists' | 'in_pool' | 'assigned_to_other'

export interface CheckHandleResponse {
  available: boolean
  /** Null when available, or for `assigned_to_other`. */
  influencer_id: string | null
  conflict: HandleConflict | null
}

export interface StageChangeRequest {
  to: Stage
  /** Optional note recorded with the move (asked for On Hold and Rejected). */
  reason?: string
}

/** `delete` requires manager or admin. `claim` takes no value (owner = me). `sync` syncs every syncable account. */
/** `pool_assign`: assign to `value` only while unassigned (per-row `not_in_pool`), for bulk assigning from the pool. */
export type BulkAction = 'change_stage' | 'assign' | 'pool_assign' | 'sync' | 'auto_sync' | 'delete' | 'claim'

export interface BulkRequest {
  ids: string[]
  action: BulkAction
  value?: string | null
}

export interface BulkResult {
  succeeded: string[]
  failed: { id: string; code: string; message: string }[]
  /** Present for async actions (sync). */
  job_id: string | null
}

export interface ReleaseRequest {
  /** Required; recorded in the activity log. */
  reason: string
}

export interface CallLogCreate {
  outcome: CallOutcome
  notes?: string | null
  follow_up_date?: ISODateString | null
}

/** `POST /influencers/{id}/follow-ups`: a follow-up without a call (e.g. set while adding the address). */
export interface FollowUpCreate {
  follow_up_date: ISODateString
  notes?: string | null
}

export type FollowUpBucket = 'today' | 'overdue' | 'upcoming' | 'history'

export interface PackageListParams {
  q?: string
  status?: PackageStatus[]
  courier?: string[]
  influencer_id?: string
  /** Sent on or after this IST date (yyyy-MM-dd). */
  sent_from?: string
  /** Sent on or before this IST date (yyyy-MM-dd). */
  sent_to?: string
  page?: number
  page_size?: number
}

export type PackageCreate = Pick<Package, 'influencer_id' | 'items' | 'address'> &
  Partial<Pick<Package, 'courier' | 'tracking_number' | 'status'>>

export type PackageUpdate = Partial<Omit<Package, 'id' | 'influencer_id'>>

export interface PipelineCard {
  id: string
  name: string
  primary_account: AccountRef | null
  profile_pic_url: string | null
  total_reach: number | null
  category: string
  assigned_to: string | null
  stage: Stage
  days_in_stage: number
  /** The next open follow-up, if any. In Data gathered, cards with one come last (soonest follow-up first). */
  follow_up_date: ISODateString | null
}

export interface PipelineColumn {
  stage: Stage
  /** Every influencer in this stage (that matches the filters). */
  count: number
  /** At most PIPELINE_COLUMN_LIMIT of them, longest in the stage first. */
  items: PipelineCard[]
}

export interface PipelineResponse {
  columns: PipelineColumn[]
}

export interface DashboardSummary {
  kpis: {
    total: number
    /** Influencers with no owner. */
    pool: number
    /** Claims since Monday 00:00 IST. Null for executives. */
    claimed_this_week: number | null
    contacted_this_week: number
    onboarded_this_month: number
    packages_in_transit: number
    follow_ups_today: number
    /** Onboarded or beyond (onboarded, package_sent, delivered) with no current agreement. */
    onboarded_without_agreement: number
  }
  funnel: { stage: Stage; count: number }[]
  by_category: { category: string; count: number }[]
  top_cities: { city: string; count: number }[]
  my_follow_ups: CallLogWithInfluencer[]
  recent_activity: ActivityWithInfluencer[]
  /** Moves onto Onboarded per week, the last 12 weeks oldest first; `week_start` = Monday (yyyy-MM-dd, IST). */
  onboarded_by_week: { week_start: string; count: number }[]
  /** Calls logged per day, the last 30 days oldest first (yyyy-MM-dd, IST). Empty without CRM access. */
  calls_by_day: { day: string; count: number }[]
  /** Creators with an account on each platform (a creator can count on several), largest first; zeros left out. */
  by_platform: { platform: Platform; count: number }[]
  /** Creators per total-followers band, smallest band first (creators with no follower count are left out). */
  follower_bands: { band: string; count: number }[]
  /** Welcome Kits per status, in status order. Empty without CRM access. */
  packages_by_status: { status: PackageStatus; count: number }[]
  /** Call outcomes over the last 30 days, in outcome order. Empty without CRM access. */
  call_outcomes_30d: { outcome: CallOutcome; count: number }[]
  /** Per active member (not Brand Specialists); managers and admins only, null for everyone else. */
  team: TeamPerformanceRow[] | null
  /** The 10 creators most recently moved onto Onboarded (still onboarded or later), newest first. */
  recently_onboarded: RecentlyOnboarded[]
}

export interface TeamPerformanceRow {
  user_id: string
  name: string
  role: Role
  /** Influencers they own now. */
  owned: number
  /** Calls they logged since Monday 00:00 IST. */
  calls_this_week: number
  /** Creators they moved onto Onboarded this calendar month. */
  onboarded_this_month: number
  /** Welcome Kits sent this month to creators they own. */
  kits_sent_this_month: number
}

/** One member's row on the Team activity page. Counts over the period use IST calendar days, both ends included. */
export interface TeamActivityRow {
  user_id: string
  name: string
  role: Role
  /** Creators they own now, and the same by stage (every stage, zeros included). */
  owned: number
  owned_by_stage: { stage: Stage; count: number }[]
  /** Calls they logged in the period (follow-ups set without a call do not count), and by outcome (every outcome). */
  calls: number
  call_outcomes: { outcome: CallOutcome; count: number }[]
  /** Open follow-ups due today and overdue now, on creators they own (or calls they made on unowned ones). */
  follow_ups_today: number
  follow_ups_overdue: number
  /** Stage moves they made in the period (automatic ones from their calls and Welcome Kits included). */
  stage_moves: number
  /** Moves onto Onboarded they made in the period (a returned Welcome Kit going back does not count). */
  onboardings: number
  /** Welcome Kits sent in the period to creators they own. */
  kits_sent: number
}

/** `GET /team-activity?from=&to=` (both yyyy-MM-dd, default today): every active executive and manager. */
export interface TeamActivityResponse {
  from: string
  to: string
  members: TeamActivityRow[]
}

export interface RecentlyOnboarded {
  id: string
  name: string
  profile_pic_url: string | null
  primary_account: AccountRef | null
  platforms: Platform[]
  total_reach: number | null
  category: string
  city: string | null
  onboarded_at: ISODateString
}

// ---------------------------------------------------------------------------
// Async jobs

export type JobStatus = 'queued' | 'running' | 'succeeded' | 'failed'

export interface Job<TResult = unknown> {
  id: string
  status: JobStatus
  /** 0–100 */
  progress: number
  result: TResult | null
  error: { code: string; message: string } | null
}

export interface JobRef {
  job_id: string
}

/** Result of POST /lookup once the job succeeds. */
export type LookupProfile = {
  [P in Platform]: {
    platform: P
    handle: string
    profile_url: string
    display_name: string
    bio: string | null
    links: string[]
    profile_pic_url: string | null
    is_verified: boolean
    metrics: PlatformMetrics[P]
    /** Other accounts found in the bio or links, e.g. a YouTube channel. */
    linked_accounts: AccountRef[]
    /** Latest posts, newest first, when the platform returns them (Instagram: the last 12). */
    recent_posts?: MediaItem[]
  }
}[Platform]

export interface LookupRequest {
  /** A lookup-method platform: instagram, youtube, threads or facebook (public Pages). */
  platform: Platform
  username: string
}

/** Failed jobs carry the first three; the 409s come back immediately (see HandleConflict). */
export type LookupErrorCode =
  | 'personal_account'
  | 'not_found'
  | 'rate_limited'
  | 'already_exists'
  | 'in_pool'
  | 'assigned_to_other'

export interface CsvPresignResponse {
  upload_url: string
  key: string
}

/** CSV fields: the details plus one handle column per platform. */
export type CsvImportField =
  | 'name'
  | 'category'
  | 'phone'
  | 'email'
  | 'city'
  | 'state'
  | 'country'
  | 'tags'
  | 'notes'
  /** Optional "added on" date: dd/MM/yyyy or ISO 8601. New creators only. */
  | 'created_at'
  /** The row's Instagram account's follower count (12400, 12,400 or 12.4K). Needs an Instagram handle in the row. */
  | 'instagram_followers'
  | Platform

/** Maps field → CSV column header. */
export type CsvColumnMapping = Partial<Record<CsvImportField, string>>

/** What to do with a row whose handle is already in the CRM. */
export type CsvDuplicatePolicy = 'skip' | 'update'

export interface CsvImportRequest {
  key: string
  mapping: CsvColumnMapping
  /** Sync every lookup-method account after the rows are saved. */
  fetch_profiles: boolean
  on_duplicate: CsvDuplicatePolicy
}

export interface CsvImportResult {
  total_rows: number
  created: number
  /** Existing influencers updated (on_duplicate = update). */
  updated: number
  /**
   * Rows skipped as the same creator: their Instagram handle (else first handle) is already in the CRM, or in an
   * earlier row of the file.
   */
  duplicates: number
  failed: number
  /** Failed rows only. `row` is the 1-based line number in the file (header = 1). `handle` = the row's first handle. */
  errors: { row: number; handle: string | null; message: string }[]
  /** Imported rows with something left out or filled in (a new category, an account another creator already has, …). */
  warnings: { row: number; handle: string | null; message: string }[]
  /**
   * Present when fetch_profiles was requested. On the API server the accounts are queued for its background sync
   * (`queued`, paced by the platform's rate limit) instead of fetched during the import.
   */
  profiles: { synced: number; failed: number; queued?: number } | null
}

export interface ExportRequest {
  filters?: InfluencerFilters
  ids?: string[]
}

export interface ExportResult {
  download_url: string
  row_count: number
}

export interface SyncResult {
  account_id: string
  audience: number | null
}

/** Result of the job started by a bulk `sync`. Counts accounts; failures carry the influencer id. */
export interface BulkSyncResult {
  synced: number
  failed: { id: string; message: string }[]
  /** Accounts handed to the API server's background sync (connected platforms), refreshed over the next hours. */
  queued?: number
}

// ---------------------------------------------------------------------------
// Duplicates & merge

export type MatchConfidence = 'high' | 'medium' | 'low'

export interface DuplicateCheckRequest {
  name?: string | null
  email?: string | null
  phone?: string | null
  /** For the "similar name + same city" signal. */
  city?: string | null
  /** bio / links (e.g. from a lookup) let the server match handles mentioned there. */
  accounts: { platform: Platform; handle: string; bio?: string | null; links?: string[] }[]
  /** Adding an account to an existing influencer: don't match it with itself. */
  exclude_id?: string
}

/**
 * `full`: you can see it. `pool`: unassigned. `restricted`: an executive's teammate owns it, so nothing about it
 * is returned (id, summary and reasons are empty).
 */
export interface DuplicateMatch {
  influencer_id: string | null
  confidence: MatchConfidence
  reasons: string[]
  access: 'full' | 'pool' | 'restricted'
  influencer: {
    id: string
    name: string
    profile_pic_url: string | null
    primary_account: AccountRef | null
    city: string | null
    assigned_to: string | null
  } | null
}

export interface DuplicateCheckResponse {
  /** Strongest first. */
  matches: DuplicateMatch[]
}

/** An open pair for review (GET /duplicates, manager/admin). `id` is stable for the pair. */
export interface DuplicatePair {
  id: string
  confidence: MatchConfidence
  reasons: string[]
  influencers: [Influencer, Influencer]
}

/** Fields the merge dialog lets you pick per record. Everything else is combined (see docs/contract-decisions.md). */
export type MergeField = 'name' | 'category' | 'phone' | 'email' | 'address' | 'location' | 'notes' | 'assigned_to'

export interface MergeRequest {
  keep_id: string
  merge_id: string
  /** Which record each value comes from; omitted fields keep the surviving record's value. */
  field_choices: Partial<Record<MergeField, 'keep' | 'merge'>>
}

// ---------------------------------------------------------------------------
// Instagram integration settings (admin only)

export type TokenStatus = 'valid' | 'expiring' | 'expired'

/** Auto-sync runs every 7 days (168 hours), the only option. */
export type SyncIntervalHours = 168

export type SyncRunStatus = 'running' | 'succeeded' | 'partial' | 'failed'

export interface SyncRun {
  started_at: ISODateString
  /** Null while the run is in progress. */
  finished_at: ISODateString | null
  status: SyncRunStatus
  synced: number
  failed: number
  /** Accounts still due after the run's latest sync (0 = caught up). */
  queued: number
  /** When the queue should be done at 1 account per 40 s (pauses for rate limits add to it); null when nothing is queued. */
  expected_finish_at: ISODateString | null
}

export interface InstagramSettings {
  connected: boolean
  /** Null when not connected. */
  business_account: { username: string; ig_user_id: string } | null
  token_status: TokenStatus
  token_expires_at: ISODateString | null
  sync_interval_hours: SyncIntervalHours
  /** Share of the Instagram API rate limit used, 0–100. */
  api_usage_pct: number
  /** Most recent first, at most 20. */
  last_runs: SyncRun[]
}

export interface InstagramSettingsUpdate {
  sync_interval_hours: SyncIntervalHours
}

/** A row of the Rejected tab (`GET /influencers/rejected`). */
export interface RejectedInfluencer {
  id: string
  name: string
  /** Instagram handle, without @; null when they have no Instagram account. */
  instagram: string | null
}

/** `POST /integrations/sync-all`: every account on a connected platform queued for the background sync. */
export interface SyncAllResult {
  /** Accounts queued (typed-in ones included, switched to auto-sync). */
  queued: number
  /** Of those, typed-in accounts switched to auto-sync. */
  switched: number
}

// ---------------------------------------------------------------------------
// Unassigned Pool

/** What an executive sees of an unassigned influencer before claiming it (no contact, address, notes or calls). */
export type PoolInfluencerPreview = Pick<
  Influencer,
  'id' | 'name' | 'category' | 'profile_pic_url' | 'is_verified' | 'total_reach' | 'city' | 'state' | 'country' | 'stage' | 'created_at'
> & {
  primary_account: AccountRef | null
  platforms: Platform[]
}

/** GET /pool and /pool/{id}: full influencers for managers and admins, previews for executives. */
export type PoolItem = Influencer | PoolInfluencerPreview

export interface PoolSettings {
  /** Most uncontacted (data_gathered) influencers one executive may hold; null = no limit. */
  claim_limit: number | null
  /** Claimed influencers with no call logged within this many days return to the pool; null = off. */
  auto_release_days: number | null
}

/** One of my claims that the auto-release job will return to the pool by tomorrow (IST). */
export interface ExpiringClaim {
  influencer: InfluencerSummary
  claimed_at: ISODateString
  release_at: ISODateString
}

// ---------------------------------------------------------------------------
// Team, categories, saved views

/** An admin adds a member (no public sign-up). */
export interface TeamMemberCreate {
  email: string
  role: Role
  name: string
  location?: string | null
  /** Server mode: their initial password (at least 8 characters), stored hashed and never returned. */
  password?: string
}

export type TeamMemberUpdate = Partial<Pick<User, 'name' | 'role' | 'location' | 'is_active'>>

export interface CategoryCreate {
  name: string
}

export type CategoryUpdate = Partial<Pick<Category, 'name' | 'is_active'>>

export interface SavedView {
  id: string
  name: string
  filters: InfluencerFilters
  sort: InfluencerSort | null
  created_by: string
  created_at: ISODateString
}

export type SavedViewCreate = Pick<SavedView, 'name' | 'filters'> & { sort?: InfluencerSort | null }

/** Replace a view's filters; its name and sort stay (PATCH /saved-views/{id}). */
export type SavedViewUpdate = Pick<SavedView, 'filters'>
