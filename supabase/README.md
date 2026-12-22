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
