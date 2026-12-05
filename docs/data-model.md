# Data model

Must match the backend exactly.
Source of truth: `src/types/index.ts`. Update both together.

- **Stage** (value · label · color): data_gathered·Data Gathered·slate | contacted·Contacted·blue |
  onboarded·Onboarded·violet | package_sent·Welcome Kit·amber | delivered·Delivered·green |
  on_hold·On Hold·gray | rejected·Rejected·red
- **Naming**: the UI calls packages "Welcome Kit(s)" everywhere (nav, page, tabs, buttons, toasts, activity text,
  API error messages). Code names, the `package_sent` key, the `/packages` URL and stored data keep "package".
- **Transitions**: data_gathered → contacted/on_hold/rejected; contacted → onboarded/on_hold/rejected;
  onboarded → package_sent/on_hold/rejected; package_sent → delivered/onboarded (returned);
  on_hold → previous stage/rejected; rejected → data_gathered (managers only). There is no override: nobody can move a
  creator outside these transitions (removed 05/12/2026), and admins can't move stages at all (see Permissions).
  → contacted requires a call log with outcome "interested"; → onboarded (from contacted) requires a current
  agreement, at least one insights summary and a rate card with at least one rate; → package_sent requires a package with courier + tracking number.
- **CallOutcome**: interested, not_interested, call_back, no_answer, wrong_number
- **DocumentType**: insights_summary, agreement
- **PackageStatus**: preparing, sent, in_transit, delivered, returned
- **AccountType**: business, creator, personal, unknown · **SyncStatus**: synced, pending, not_synced, error
- **Role**: admin, manager, executive, brand_specialist ("Brand Specialist")
- **User** (team member): id (`usr_…`), name, email, role, location (free text, ≤ 80, nullable), is_active,
  created_at. **TeamMemberCreate** (POST /team): email, name, role, location?, password (server mode; ≥ 8
  characters, stored hashed, never returned). **TeamMemberUpdate**: name?, role?, location?, is_active?. The team
  record decides access and role; sign-in data lives apart (`credentials`, `sessions`; `server.md`).
- **Categories** (defaults for a new workspace; admins manage them in Settings → Categories): Fashion, Beauty, Food, Tech & Gadgets, Travel, Fitness & Lifestyle, Lifestyle, Gaming & Esports, Finance, Art & Designs, Marketing & Business
- **Platform**: instagram, youtube, tiktok, facebook, threads, pinterest, linkedin, snapchat
- **SyncMethod** (default per platform): `lookup` = instagram, youtube, threads, facebook (public Pages);
  `connect` = tiktok, pinterest; `manual` = linkedin, snapchat, and personal Instagram / Facebook profiles.
  **ConnectStatus** (connect accounts): not_connected, link_sent, connected, expired.
- **SocialAccount**: id, influencer_id, platform, handle (lowercase, no @; unique per platform), profile_url,
  is_primary, sync_method, sync_status, last_synced_at, connect_status, connect_link_expires_at, display_name,
  profile_pic_url, bio, links[], is_verified, created_at, **metrics** (per platform, every value nullable):
  instagram {followers, following, posts, engagement_rate %, avg_likes, avg_comments, account_type} ·
  youtube {subscribers, total_views, video_count, avg_views_recent, channel_country} ·
  tiktok {followers, following, total_likes, video_count} · facebook {page_followers, page_likes, page_category} ·
  threads {followers, avg_likes_recent, avg_replies_recent} · pinterest {followers, monthly_views, pin_count,
  board_count} · linkedin {followers, connections} · snapchat {subscribers}.
  Labels, audience metric and URL patterns live in `src/lib/platforms.ts` (`PLATFORM_META`).
- **Influencer**: id, name, category, phone (E.164 with default +91 when it's a number, else as typed), email, address {line1, line2, city, state,
  postal_code, country}, city, state, country, profile_pic_url (primary account's), is_verified (any account),
  accounts[] (≥1, primary first), total_reach, stage, assigned_to, tags[], notes,
  onboarding_checklist {called, agreement_signed, insights_received, address_collected, ig_connected},
  documents {insights_count, has_agreement} | null (derived; null while unassigned),
  rate_card {per_reel, per_post, per_story (whole rupees, INR, ≥ 0, each nullable), complimentary (free text ≤ 500,
  nullable), updated_at, updated_by} | null, created_at, updated_at
- **CallLog**: id, influencer_id, called_by, outcome, notes, follow_up_date, follow_up_done, created_at
- **Package**: id, influencer_id, items [{name, qty}], address, courier, tracking_number, status, sent_at, delivered_at
- **Document**: id, influencer_id, type, title, file_name, content_type, size (bytes), uploaded_by, uploaded_at, notes.
  `insights_summary` adds period_start, period_end (yyyy-MM-dd), platform (optional). `agreement` adds signed_on,
  valid_until (optional) (yyyy-MM-dd), is_current.
- **Activity**: id, influencer_id, actor, type, payload, created_at. Types: created, updated, stage_changed, assigned,
  call_logged, package_created, package_updated, claimed `{}`, released `{from, reason, auto?}`,
  account_synced `{platform, handle, audience}`, account_added `{platform, handle}`,
  connect_link_sent `{platform, handle, emailed_to}`, merged `{merged_id, merged_name, fields, stage_from?, stage_to?}`,
  document_uploaded `{document_id, type, title}`, document_deleted `{document_id, type, title}`
- **AccountSnapshot**: audience, captured_at (one per IST day a sync ran, 365 days) · **MediaItem**: thumbnail
  (null when withheld), permalink, likes (null when hidden), comments, posted_at
- **Permissions**: executive = view/add/edit/call/package/change stage on **their own** influencers (no Unassigned Pool:
  they can't see or claim from it; what they add is theirs), release their own to it; manager += see everything, the pool, claim, assign/reassign, release anyone's,
  reopen rejected, delete, import/export, review & merge duplicates, the **Team activity** page (every executive and manager);
  admin = oversight only (changed 05/12/2026): everything a manager can do **except** `call:log`, `stage:change`,
  `stage:reopen` and `package:manage` (no calls, no stage moves, no Welcome Kit changes; the pipeline, calls and Welcome Kits are visible,
  read-only; the server answers 403), plus manage team, categories, integrations, pool guards, export one influencer's
  personal data (JSON), and the Dashboard activity feed. Calls and moves an admin made earlier stay as history.
  The `stage:override` permission is gone. **Brand Specialist** = read-only, onboarded creators only (Onboarded,
  Welcome Kit, Delivered): the Dashboard's onboarded numbers, the Influencers list and the Onboarded tabs (both without
  Stage, Assigned to, Docs, selection or saved views; with Per reel / Per post / Per story columns), and a read-only
  profile that opens with the **rate card** (then identity, accounts, location, address, tags, notes). **Never phone or
  email**: stripped from every response they get and not searchable. No pool, pipeline, calls, Welcome Kits, documents or
  activity. Only an admin can give someone this role.
  **Documents**: upload = executive (own influencers only), manager, admin; delete (soft) = manager and admin only;
  view follows influencer scoping and is never offered for pool (unassigned) influencers.
