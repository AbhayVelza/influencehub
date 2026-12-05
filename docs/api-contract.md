# API contract

The API: `src/backend/handlers` implement it, on the API server over PostgreSQL (in the browser in prototype mode). Detailed behaviour is in `contract-decisions.md`.

Paths under `/api/v1`, answered for the signed-in team member (session cookie; prototype mode: the "Acting as" member). Lists → `{ items, total, page,
page_size }`. Errors → `{ error: { code, message } }` (`contract-decisions.md`, Acting member & team). Document files:
`PUT` / `GET /files/<key>` (stored in PostgreSQL).
- GET /influencers (q, category[], platform[], country[], state[], city[], stage[], assigned_to[], reach_min,
  reach_max, followers_min, followers_max, per_reel_max, per_post_max, per_story_max, agreement=signed|missing, insights=received|missing, sort (also per_reel, per_post, per_story), page, page_size) · GET /influencers/filter-options (same filters as the list, no sort / paging → options with faceted counts; `contract-decisions.md`, Filter options)
- POST /influencers · GET/PATCH/DELETE /influencers/{id} (PATCH takes `rate_card: {per_reel?, per_post?, per_story?, complimentary?} | null`: replaces the card, null clears it; `contract-decisions.md`, Rate card) · GET /influencers/check-handle?platform=&handle=
- POST /influencers/{id}/stage {to, reason?} (→ onboarded from contacted: 422 `requirement_missing` without a rate card that has a rate; standard moves only, no override; 403 for admins) · POST /influencers/bulk {ids, action, value}
- GET /influencers/{id}/activity · POST /influencers/{id}/accounts · POST /influencers/merge
- PATCH /accounts/{id} {metrics} · POST /accounts/{id}/sync → {job_id} · POST /accounts/{id}/connect-link
  {send_email?} → {url, expires_at, emailed_to} · GET /accounts/{id}/snapshots · GET /accounts/{id}/media
- POST /duplicates/check · GET /duplicates · POST /duplicates/{id}/dismiss
- GET /influencers/{id}/calls · POST /influencers/{id}/calls · POST /influencers/{id}/follow-ups (the POSTs and POST /calls/{id}/done: 403 for admins) · GET /calls/follow-ups?bucket=today|overdue|upcoming|history · POST /calls/{id}/done
- GET/POST/PATCH /packages (POST / PATCH: 403 for admins) · GET /pipeline · GET /dashboard/summary
- GET /team-activity?from=&to= → {from, to, members[]} · GET /team-activity/{userId}/recent?from=&to= (manager, admin; `contract-decisions.md`, Role changes)
- GET /influencers/{id}/documents · POST /influencers/{id}/documents {key, type, title, ...metadata} ·
  GET /documents (type[], q, uploaded_by[], uploaded_from, uploaded_to, page, page_size) ·
  POST /documents/presign {influencer_id, type, file_name, content_type, size} → {upload_url, key} ·
  GET /documents/{id}/download → {url} · DELETE /documents/{id}
- GET /integrations → {profile_lookup} · POST /integrations/sync-all (admin) → {queued, switched} · POST /lookup {platform, username} → {job_id} · POST /imports/csv/presign · POST /imports/csv/upload {key, text} · POST /imports/csv → {job_id}
- POST /exports/influencers → {job_id} · GET /jobs/{id} → {status, progress, result, error} (only the member who started it; 404 for anyone else)
- GET /events (server mode): Server-Sent Events for the signed-in, active member; each event's data is only
  `{"v": <number>}`, sent after a save that changed data (`contract-decisions.md`, Live updates). 401 signed out,
  503 `too_many_streams`
- POST /auth/sign-in {email, password} · GET /auth/session · POST /auth/sign-out · POST /auth/password
  {current_password, new_password} · POST /auth/set-password {user_id, password} (admin)
- GET /me · GET /team · POST /team {email, name, role, location?, password} (admin) → User · PATCH /team/{id} {name?, role?, location?,
  is_active?} · DELETE /team/{id} (admin; deactivated members only) → 204 · GET/POST/PATCH/DELETE /categories · GET/POST/PATCH/DELETE /saved-views
- GET /pool (same filters, sort and pagination as /influencers) · GET /pool/filter-options · GET /pool/{id} ·
  GET /pool/expiring · POST /influencers/{id}/claim · POST /influencers/{id}/release {reason} ·
  POST /influencers/bulk actions `claim`, `pool_assign` · GET/PATCH /settings/pool {claim_limit, auto_release_days}
Async actions return job_id; UI polls GET /jobs/{id} every 2 s.
