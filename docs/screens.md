# Screens

Implementation is under `src/pages/`, `src/components/` and `src/services/`.

**Filters are collapsed everywhere** (Influencers, Pipeline, Pool, Onboarded tabs, Documents, Welcome Kits): one "Filters" button
(with the number of active filters, and "Clear all" beside it on Documents / Welcome Kits) opens them; search and the chips of
active filters stay visible. `CollapsibleFilters` in `components/common/collapsible-filters.tsx`.

1. **App shell**: sidebar (Dashboard, Influencers, Unassigned Pool w/ count, Possible duplicates w/ count
   (manager/admin), Pipeline, Team activity (manager/admin), Calls & Follow-ups w/ due-today badge, Welcome Kits, Documents, Onboarded (expands to a grid of platform logo links, 4 per row),
   Settings admin-only); top bar: global
   search, "+ Add Influencer", notifications, account menu ("Account menu"): theme, then **Change password** (dialog: current, new,
   confirm → toast "Password changed") and **Sign out** in server mode, or **Acting as** and **Reset prototype data**
   in prototype mode.
   **Sign-in** (server mode, `/login`, outside the shell): "Sign in to InfluenceHub", Email + Password, errors in an
   alert, "No account? Ask an admin to add you."; returns to `?next=`. Signed-out visits go to `/login?next=…`; a
   deactivated member sees "No access to InfluenceHub" with Sign out.
2. **Dashboard**: KPIs (total, pool, contacted this week, onboarded this month, packages in transit, follow-ups today, onboarded without agreement → filtered list),
   onboarded per week (columns, 12 weeks) + calls per day (area, 30 days), pipeline funnel (click → filtered list) + my
   follow-ups, Welcome Kits by status + call outcomes (segmented bars) + creators by platform (meter list), follower
   size (opens as a table; chart one click away) + by-category + top-cities bars, team performance table (shown to managers and admins; rows for executives and managers only, like Team activity), recently onboarded table,
   compact activity feed beside it (admins only). Every chart has a table view; one column on phones, 2–3 per row from tablets up. Brand Specialist:
   two KPIs, onboarded per week, platform, follower size, category, cities and recently onboarded only.
3. **Influencers list**: header w/ count + Import CSV / Export / + Add; search; Saved views; filters
   Category/Platform/Country/State/City/Stage/Assigned/Agreement (signed, missing)/Insights (received, missing)/Total followers; chips; table; bulk bar; pagination. Columns:
   name+avatar+verified, category, primary account, platforms, Instagram followers, phone, email (shown by default), city,
   state, country, stage, assigned to, docs (Insights ✓/✗, Agreement ✓/✗; — in the pool), sync (primary), last synced
   (primary; "3 days ago", amber **Stale** marker after 8 days, as on each account in Social accounts). Filters in URL. Every option shows a count that follows the other active filters (ticking Stage updates the
   Category / Country / … counts, and the reverse); options with nothing left stay listed, dimmed at 0. Clear one filter
   ("Clear <filter>" in its menu, a chip's ×) or all ("Clear all").
4. **Influencer detail**: header (avatar, name, primary account, category, platforms, total followers, location, Stage ▾,
   Owner ▾, Log call, Create Welcome Kit (hidden for Rejected; the Welcome Kits page picker skips them too), ⋯) + stage stepper. Left: **Social accounts** — a list of accounts (tabs), each
   with its platform's stat cards (`PLATFORM_META` labels), method + status (Sync now / Send connect link (copy or
   email) / Edit stats), growth chart where snapshots exist, recent posts (Instagram, YouTube); + Add account (with
   duplicate check). Admins see the stage as a label (no menu) and no Log call / Create Welcome Kit. **Brand specialist profile**: the rate card first (large: Per reel, Per post, Per story in ₹, Complimentary), then details (no phone or email), then Social accounts and followers. Right tabs: Overview, Calls, Welcome Kits, Documents, Activity. Overview has a Rate card section (per reel / post / story in ₹, complimentary text, Edit for whoever can edit the influencer) and its address form has an optional "Follow up on" (calendar; sets a follow-up without logging a call).
5. **Add / Import modal**: Look up a profile (platform + username → job → preview with the platform's stats, "Also
   found" linked accounts → details → duplicate check → save); Manual (several accounts, personal-profile toggle,
   audience for manual accounts); CSV (per-platform columns, optional "Added on" date column, preview w/ errors +
   "Possible duplicate" column).
   "Possible same creator" warning: Add account to existing / Create anyway; teammates' matches stay anonymous.
6. **Pipeline kanban** (cards show an open follow-up; in Data gathered those cards come last; read-only for admins: cards can't be picked up) · 7. **Calls & Follow-ups** · 8. **Welcome Kits** (as before; handles show as primary account).
9. **Settings (admin)**: Instagram integration status + sync frequency (with the queue and its expected finish time
   while accounts are waiting; the recent-runs table has a "Left in queue" column), team & roles, categories, pool guards.
   **Team**: "Add member" → "Add a team member" dialog (Name, Email, Role, Location, Initial password in server mode) →
   toast "Added <name> as <Role>"; change role, edit location inline, **Set password** (server mode), deactivate /
   reactivate.
10. **Unassigned Pool**: list filters (no owner filter) in the URL; row → preview drawer (not the profile).
   Managers and admins only (executives have no pool: no menu item, page, Dashboard tile or claim prompts).
   Full details + Claim, Assign to… / bulk "Assign N…"
   dialog (tick one or more people with each one's share shown → confirm with the counts → "Assigning…" → toast;
   rows not assigned stay selected unless they've left the pool).
   An executive opening an influencer they don't own (unassigned or a teammate's) gets 404.
11. **Possible duplicates** (manager/admin): pairs side by side with confidence + reasons; Merge (pick survivor,
   per-field values, owner if different; summary of combined accounts and resulting stage) or Dismiss.
12. **Documents** (sidebar page): every document you can see with creator, type, period / signed date, file, uploaded by
   and uploaded at; filters type, creator search, uploaded by, uploaded date range (all in the URL); preview / download /
   delete (manager/admin); "Upload" asks for the creator first, then the same upload dialog as the influencer's
   **Documents** tab (Insights summaries; Agreement = current one + version history; upload buttons, metadata forms,
   preview dialog for PDF and images, progress bar while uploading).
14. **Team activity** (manager, admin; `/team-activity`, sidebar after Pipeline): "who is doing what". A member picker (All members, or one
   executive / manager) and a period (Today, This week, This month, Custom dates with two dd/MM/yyyy date inputs + Apply;
   `member`, `period`, `from`, `to` in the URL). Default = **All members**: one row per member (creators, calls, follow-ups today,
   overdue, stage moves, onboarded, Welcome Kits sent); a row opens that member. A member: tiles (calls logged, stage moves,
   onboardings, Welcome Kits sent, follow-ups today, overdue), creators owned by stage (bars in the `STAGE_META` colours), calls
   by outcome, and their recent activity in the period (each linking to the creator). Skeleton, empty (no executives or managers
   yet), and error + retry states; the table scrolls sideways on phones. A caption says which numbers are over the period and
   which are as of now. Rules: `contract-decisions.md` (Role changes). Admins and managers only: executives get "You don’t have access".
13. **Onboarded** (every role; executives see their own): `/onboarded` = one card per platform with its count;
   `/onboarded/:platform` = every onboarded creator (stage Onboarded, Welcome Kit or Delivered) with an account on that platform (documents not
   required; the docs column and the Agreement / Insights filters show what's missing). Same search / filters / chips /
   sort / pagination as the list (no Stage or Platform filter: the rule is fixed) plus a **Followers** range filter on that platform's own account (next to Total
   reach; `followers_min/max` in the URL, a chip, the other filters' counts follow it); columns: name, that platform's account + audience, category, total reach, stage,
   phone, email, city, state, country, owner, docs, that account's sync status. For brand specialists, managers and admins also **Per reel / Per post / Per story** columns (₹, a dash when not on file, sortable) after Total followers, and "Per reel / post / story up to ₹X" filters behind Filters (a chip each, server-side); brand specialists never get the phone and email columns or searching by them. No bulk actions. "All platforms" link
   back. Rules: `contract-decisions.md` (Onboarded tabs).

## Phases (all complete)
1. Scaffold, theme, app shell, routing, types, API client, data layer. 2. Influencers list.
3. Influencer detail. 4. Add / Import modal. 5. Pipeline, Calls, Welcome Kits. 6. Dashboard, Settings, polish.
Then: Unassigned Pool; multi-platform accounts, Facebook, connect links, duplicate detection and merge; Documents;
Onboarded tabs; PostgreSQL behind the API server (Firebase removed); custom email + password sign-in.
