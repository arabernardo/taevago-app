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


## D1 — Shared restroom database foundation (read-only development preview)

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

The D1 SQL and frontend implementations are committed for review; migration
application and live database verification must be performed separately.
