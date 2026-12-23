# Taevago database setup (B5A.3)

Use the dedicated Taevago development Supabase project, not Quick Notes or another app.
In Dashboard > SQL Editor, run the complete migration
`migrations/20261222000100_create_profiles.sql` once. It is transactional and
intentionally fails if an unexpected profiles table already exists; do not drop
existing data to resolve a conflict. Record successful application locally.
For subsequent CLI migration management, reconcile migration history before pushing.

Next run the complete `tests/profiles_security.sql` in a new SQL Editor query.
This owner-only test uses two synthetic auth rows and transaction-local JWT claims
to exercise PostgreSQL grants and RLS. All fixtures roll back. If a statement fails,
ensure the transaction is rolled back before retrying. No real signup emails are sent.
Do not run on a production project. Expected final result: B5A.3 profile security
checks passed; fixtures rolled back. This is not an end-to-end Auth API test;
real signup and two-account API verification remain B5A.16.

Profiles are private, automatically provisioned, and cascade on auth-user deletion.
Only display_name is client-writable; names are 1–80 characters with non-whitespace
content. Signup metadata supplies the initial name, with a neutral fallback
(Tae Hero); existing accounts are backfilled with that fallback. Never use user
metadata for roles, points or trust. No privileged key is required by frontend.


## D1 — Shared restroom database foundation (historical setup)

If D2/D3 have already been applied, do not rerun the D1 security suite: the D1 RPC signatures have been replaced. Use the D2/D3 instructions below.

**Do not change the live Vercel environment or Android build settings yet.**
The existing demo users' CRs are local-device/account mock records. They are
not automatically uploaded and no local data will be deleted by this migration.

### Apply and validate in the dedicated Taevago test project

1. Confirm the dashboard project is your Taevago test project and the B5A
   profiles migration was already applied (do not run it again).
2. In SQL Editor, create a new query and copy the entire file
   `migrations/20261223000100_shared_restrooms.sql`. Run once. This transaction
   intentionally fails on existing conflicting objects; investigate rather than
   dropping or overwriting existing data. It adds five empty tables.
3. Apply `migrations/20261223000200_fix_create_place_coordinates.sql` in a new SQL Editor query. This replaces only the Add CR database function, resolves PostgreSQL 42702 (ambiguous lat/lng), and keeps writes disabled. If the first migration was already applied, run only this correction. If a previous security test failed inside its transaction, roll it back before applying the correction.
4. Locally, `npm run verify:shared-migration` checks migration text and write-grant gates; it does not execute SQL. In a separate SQL Editor query, run the entire
   `tests/shared_restrooms_security.sql`. The script uses synthetic verified
   and unverified accounts and owner-only fixture writes. It rolls everything
   back; expected result: **D1 shared-restroom security checks passed; fixtures
   rolled back**. If it fails, roll back before retrying. Do not run against a
   production database. The SQL test is not a real Auth/Data API test.
5. Check Tables: places, reviews, feature_votes, confirmations and reports have
   RLS enabled. No public/anonymous/authenticated direct table grants, and no
   client write RPC execute grants. Existing profiles remain private.
6. Optional local read-only preview: add `VITE_APP_MODE=development` and
   `VITE_DATA_SOURCE=supabase` to ignored `.env.development.local` (use the
   matching test project URL and publishable key). Restart `npm run dev`.
   Shared preview has no demo seed, no mock GPS/proximity bypass, and no
   offline write fallback. Verify the shared-preview notice and empty Explore
   results when no real records exist. Restore mock settings afterward if
   desired. Use the same verified-account login as before.
7. D2/D3 will finish contribution security, grant only reviewed write endpoints,
   and verify two real accounts can create/read shared records before hosting
   changes. Do not grant execute manually or use the service-role key in the app.

### Data model and decisions

- places contain restroom coordinates (not the contributor's GPS history),
  access, category, source, pending/live/closed/hidden status, optional hours
  and price. New submissions start pending; unknown hours remain unknown.
- reviews retain stars, comments and the review's feature selections;
  feature_votes retain the latest vote per user, place and feature.
- confirmations enforce one record per user/place; review contributions may
  confirm a place. Aggregate ratings and votes are calculated by the database.
- reports are private; only the backend/owner may currently inspect them.
  The schema supports place/review targets; photo reports need a future photo
  model. Other requires nonblank details. No automatic report moderation.
- profiles stay unchanged. Preview contribution totals are calculated from
  shared records and trust remains newcomer until D3 defines approved trust.
  Reviewer display names are not copied from profiles; use You/Community member.
- Auth deletion cascades reviews, votes, confirmations and reports and clears
  the creator ID on retained locations. D2/D5 must verify and approve actual
  deletion/retention behavior and update privacy policy before rollout.
- Search uses a latitude index plus exact great-circle distance, capped at 3 km.
  No PostGIS extension required for D1. Revisit indexed geographical search,
  pagination/capacity, duplicate matching and concurrency before scale.

The owner confirmed the D1 SQL security test passed after the coordinate fix.
D2/D3 supersede the read-only development preview and D1 RPC signatures.

## D2/D3 — Account-bound contributions and server rules

The D2/D3 migration adds no demo data and does not modify any applied migration.
It enables checked write RPCs for explicitly approved verified test accounts only.
The **private allowlist starts empty**. This security gate is in the database,
not only the UI. Even developers have no GPS bypass in shared mode.

### Apply and verify

1. Confirm the intended Taevago **test** Supabase project already has the B5A
   profile migration, D1 migration and D1 coordinates fix. Do not rerun them.
2. In a new SQL Editor query, run the entire
   `migrations/20261223000300_account_bound_contributions.sql` once.
   It replaces old RPC signatures, adds the private test allowlist and
   confirmation kind, and keeps direct table access revoked.
3. Run `tests/account_bound_contributions.sql` in a separate query. It creates
   synthetic accounts and fixtures, uses transaction-local Auth claims and
   actual authenticated/anonymous database roles, then rolls back. Expect
   **D2/D3 account and contribution security checks passed; fixtures rolled back**.
   If it fails, roll back before retrying. Do not run the old D1 security test
   after the new migration. This suite is not an end-to-end Auth/API test.
4. Only after the suite passes, approve the specific verified test accounts
   you intend to allow to write. In SQL Editor, replace example addresses
   with your actual existing Taevago test account emails (do not share them
   or any credentials in chat):

   ```sql
   insert into taevago_private.contribution_testers (user_id)
   select id from auth.users
   where email in ('test-a@example.invalid', 'test-b@example.invalid')
     and email_confirmed_at is not null
   on conflict do nothing;

   select count(*) as approved_test_accounts
   from taevago_private.contribution_testers;
   ```

   To revoke a tester, the owner can delete that user ID from the private
   allowlist (does not delete their contributions or account). Do not grant
   direct client table access or use the service-role secret in the app.
5. Locally, set `VITE_APP_MODE=development` and `VITE_DATA_SOURCE=supabase`
   in ignored `.env.development.local`; ensure matching public URL and
   publishable key in `.env.local`. Restart `npm run dev`. Sign in with
   approved account A, add a genuine nearby CR, then sign in as approved B
   in a separate browser profile and refresh Explore. Use verified accounts
   with real GPS near the submitted coordinates. Use a third approved account
   to test the second independent confirmation. Nonmembers can read but
   cannot submit. No background write queue or local mock fallback.
6. Verify duplicate/cooldown/limit rejection, privacy, network interruption,
   account switching, two independent confirmations and synthetic test-account
   deletion. Test concurrent requests on actual Supabase (embedded SQL
   tests do not simulate competing sessions or PostgREST token delivery).
7. Do not change Vercel or Android release settings until D4/D5 are complete
   and accepted. Shared user-generated contributions are not independently
   verified; the live demo stays sample-only and the real-data path never
   imports those samples.

### Server rule decisions

- Rolling 24 hours: 5 places, 20 reviews, 30 direct confirmations, 10 reports.
  Reviews may confirm automatically; those implicit confirmations do not
  earn 3 extra points or count as direct confirmation contributions.
- Identical normalized names within 50m are rejected regardless of client
  acknowledgement; differently named nearby restrooms require acknowledgement.
  Closed, visible restroom records are included in duplicate checks.
- 150m proximity for place submission/review/confirmation; reports can be
  submitted remotely. GPS is client-reported and can be manipulated.
- No rating or confirmation of your own restroom in shared mode; one review
  per place per 30 days; one distinct confirmation per other account. All
  submitted places require two independent confirmations, even for trusted users.
  Hidden records are excluded; deletion may bring an automatically verified
  place back to pending.
- Points derive from non-hidden accepted records: 20/10/3; trust thresholds
  5 and 25 eligible contributions. Levels do not bypass rules. These are not
  moderator-approved safety ratings; D5 must define moderation/reward policy.
- Shared results reveal only the viewer's own account identifier and total
  confirmations, not other account IDs. Profile details and private reports
  are not publicly accessible. Account deletion retains restroom locations
  without creator ID and cascades dependent user contributions/allowlist.
- The new RPC signatures include an expected account checked against the
  verified request identity. The app fails rather than queues/retries shared
  submissions when offline. Refresh Explore on the second device to see changes;
  realtime subscriptions are not part of this phase.

Local verification used an embedded PostgreSQL engine (PGlite, temporary
external tooling) with minimal simulated Auth users, claims, roles and the
actual migrations/SQL test suites. This validates SQL execution and
database grants in that harness, not the real Supabase Auth API, concurrency,
project configuration or live deployment.

## D5 — Report review and moderation

Adds a moderator list, a report lifecycle (open → resolved/dismissed) and an
audit log, plus five checked RPCs used by the app's hidden **Moderation**
page (Settings → Moderation → Review reports, visible to moderators only).
No moderators are added by the migration, and no data is changed except
that existing reports become `open`.

### Apply and verify

1. Confirm the D2/D3 migration is applied. Do not rerun earlier migrations.
2. In a new SQL Editor query, run the entire
   `migrations/20261224000100_moderation.sql` once.
3. Run `tests/moderation_security.sql` in a separate query. Expect
   **D5 moderation security checks passed; fixtures rolled back**.
   If it fails, roll back before retrying.
4. Approve moderator accounts (verified accounts only). Replace the example
   address in your own SQL Editor; never share real emails in chat:

   ```sql
   insert into taevago_private.moderators (user_id)
   select id from auth.users
   where email = 'moderator@example.invalid' and email_confirmed_at is not null
   on conflict do nothing;
   ```

   To revoke: `delete from taevago_private.moderators where user_id = '<id>';`
   Being a moderator does not make an account a contribution tester, and
   vice versa.
5. Audit trail (owner only):

   ```sql
   select created_at, action, place_id, review_id, report_id, new_status, note
   from taevago_private.moderation_log order by created_at desc limit 50;
   ```

### Moderation rules

- Moderators see the report reason/note and the reported restroom or review,
  never who reported it or who wrote the content.
- **Hide** removes a restroom from all lists, details and duplicate checks and
  from its creator's points. **Mark closed** keeps it visible as closed.
  **Restore** sets it back to Unverified; live status is still derived from
  two distinct confirmations. Any of these marks the restroom's open reports
  as handled. Hidden and closed restrooms are listed under **Hidden or closed
  restrooms** on the Moderation page so they can be restored.
- **Remove review** permanently deletes the review (and its reports). If the
  reviewer has no other review of that restroom, their feature votes and the
  confirmation that came with the review are removed too.
- **Mark handled / Dismiss** closes a single report without changing content.
- All actions are written to `taevago_private.moderation_log` (IDs and the
  optional note only; no review text). Deleting a moderator account keeps
  the log entries without the moderator ID.
- Verified with the same embedded PostgreSQL harness as D2/D3
  (all three SQL suites pass together); not yet run on real Supabase.
