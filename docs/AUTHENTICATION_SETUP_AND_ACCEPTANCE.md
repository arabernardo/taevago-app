# Authentication — setup and acceptance (B5A.17)

Current scope: mandatory **real Supabase accounts** and private profiles, with
**labeled local sample restroom data**. The web/PWA is a development or closed
demo, not a public restroom service. Native sign-in is Phase C5; shared data,
moderation, retention and public legal consent remain Phase D/release work.

## 1. Local setup

Use the dedicated Taevago development project. Do not mix it with other apps
or production accounts.

1. In Supabase, enable email/password and Confirm email. Keep the default
   confirmation and recovery email templates using the ConfirmationURL link.
2. Apply the versioned profile migration and rollback-only RLS check as described
   in [database setup](../supabase/README.md). RLS (row-level security) is the
   database rule that restricts each account to its own rows.
3. Deploy the existing [delete-account function](../supabase/functions/delete-account/README.md)
   with JWT verification enabled in the development project only. JWT means a
   signed access token that proves the caller's identity until it expires.
4. Create an ignored `.env.local` at the repository root:

   ```dotenv
   VITE_SUPABASE_URL=https://YOUR_PROJECT_REF.supabase.co
   VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_YOUR_PUBLIC_KEY
   ```

   Replace placeholders with the matching project's public URL and publishable
   key. Vite embeds VITE_ values in the browser bundle; never put a service-role
   key, database password, Google client secret, SMTP password, or user token here.
   Leave the tracked development/demo mode files unchanged. Restart Vite after
   configuration edits.
5. Use Node 22+, run `npm ci`, then `npm run go` for development or
   `npm run go:preview` for a production-build preview. Both run automated checks.
   Use the localhost URL printed by Vite; if its port changes, add the exact
   matching callback URLs or use the expected port.

## 2. Redirect URLs (Supabase Authentication → URL Configuration)

Set the Site URL to your intended local test origin (for example
`http://localhost:4173`); add the following exact Redirect URLs. A redirect is
the address the browser returns to after authentication.

| Flow | Development | Production preview |
|---|---|---|
| Confirm email | http://localhost:5173/auth/callback | http://localhost:4173/auth/callback |
| Password reset | http://localhost:5173/reset-password | http://localhost:4173/reset-password |
| Google sign-in | http://localhost:5173/auth/google-callback | http://localhost:4173/auth/google-callback |

Keep the same browser/profile and origin during the entire flow. PKCE is a
one-time proof stored by the starting browser and checked when exchanging the
returned code. A different browser, origin, port or cleared storage can lose
that proof. Do not add broad wildcard redirects.

For B6, after obtaining the actual HTTPS demo URL, set it as the Site URL and
add that exact origin with each of the three paths above. Retain localhost
only in the dedicated development project as needed. Configure hosted
Google origins too. Native redirect handling comes separately in C5.

## 3. Google sign-in

1. In Google Cloud, open Google Auth Platform; configure the Taevago brand
   and External audience, keep publishing status Testing and add the designated
   Google test accounts.
2. Create a Web application OAuth client. OAuth lets Google verify identity
   without Taevago receiving the Google password.
3. Authorized JavaScript origins: `http://localhost:5173` and
   `http://localhost:4173` (origin only, no path). For B6 add the exact HTTPS origin.
4. Authorized redirect URI: copy the exact callback displayed by Supabase's
   Google provider, normally `https://YOUR_PROJECT_REF.supabase.co/auth/v1/callback`.
   This is distinct from Taevago's `/auth/google-callback` return path.
5. In Supabase Authentication → Sign In / Providers → Google, enable Google and
   save the matching Client ID and Client Secret there only. Keep Google
   in Testing until release consent, privacy and production configuration are ready.
6. Test Google signup/login from the same browser tab and verify direct Explore
   navigation, Profile identity and refresh persistence. Cancel/retry and test
   existing-email linking with disposable accounts during final acceptance.

## 4. Email limits and troubleshooting

Supabase's built-in email service is for limited development use, normally
restricted to project-team email addresses and subject to provider limits.
Check the current dashboard limits rather than assuming unlimited free delivery.
Taevago's 60-second resend/request cooldown is only a client-side guard; it
cannot override provider limits. Before broader testing or public signup,
configure a suitable custom SMTP provider (a service that sends email), verify
sender/domain delivery, rate limits and cost/quota, and test both confirmation
and recovery. Never disable email confirmation merely to get past a limit.

Use a disposable account, check spam and the Auth logs, and avoid repeated
requests. Messages intentionally avoid confirming whether an email exists.
If confirmation exchanged unsuccessfully, try verified email/password login
first; a resend might not recreate the PKCE proof. For reset errors, sign out
and request a fresh link in the original browser/origin. Do not change templates
to a token-hash flow without implementing that flow.

If Google finishes but the callback appears stuck, record only the progress
message and status code (never the response body, tokens or callback query).
Confirm the latest build/worker is active, rebuild from the latest branch, and
use the PWA update flow or a clean test browser profile if needed. DevTools
Bypass for network is diagnostic only; repeat with it disabled. A successful
token exchange does not prove navigation completed. Follow the callback's
fresh-login guidance if it times out.

## 5. Account lifecycle and boundaries

- **Signup:** enter display name, email and Taevago password; verify email then
  log in. Google can create/sign in to an eligible verified account directly.
- **Login:** eligible non-expired sessions open Explore or the safe requested
  internal page. Recovery-pending, expired, unverified or deleted sessions cannot
  unlock protected content. GPS starts only when authenticated and needed.
- **Profile → gear → Settings:** edit display name online; confirmed logout
  signs out this browser session (not every device). Demo data stays attached
  to the same user. Offline signout clears local access; remote revocation may
  not be confirmed.
- **Reset:** request a fresh link, open in the same browser and complete within
  the app's 10-minute in-memory update window. Password change signs out; log
  in again. A page reload loses the update grant.
- **Deletion:** Settings requires explicit confirmation and Taevago password.
  A Google-only account must first establish a Taevago password through the
  verified-email recovery flow; never provide the Google password to Taevago.
  The server function verifies the caller, reauthenticates, revokes refresh
  sessions and deletes that user and their associated profile. Current-origin
  local demo keys are removed. Existing access tokens may remain valid until
  expiry; other browsers, anonymous data, provider backups/logs are outside
  this cleanup. Revisit shared contribution retention before Phase D release.
- **Offline:** previously cached app with a still-eligible SDK session can use
  labeled local data. If refresh is required and fails, access stays gated.
  First-time offline login/signup and remote account changes are unavailable.
- **Security:** browser SDK storage can be read by code on the same origin;
  prevent XSS (untrusted code running in the page). Frontend guards and local
  storage are not substitutes for server RLS. No auth/API response belongs in
  the service-worker cache. No private credentials or account screenshots in Git.

## 6. Consolidated acceptance (pending unless stated)

Record branch/commit, environment, browser/device, date, pass/fail and issue
for each check. Use disposable test accounts and never disclose tokens.

Previously owner-confirmed: local email registration/confirmation/login (15/15),
database/RLS SQL setup (10/10), deletion workflow (24/24), Settings refinement
(16/16), Google configuration (17/17) and same-tab live local Google sign-in
including normal worker operation. These do not replace final regression.

- [ ] Automated baseline: `npm ci` (when installing fresh), `npm run typecheck`,
  `npm test`, `npm run build`, `npm run verify:pwa`. Pattern checks are not proof
  of no secrets; use synthetic public config for build-only verification.
- [ ] Signed-out root and protected direct links; no GPS before authentication;
  safe return path; login/refresh/relaunch; invalid credentials and duplicate
  registration; email confirmation and resend/expired links.
- [ ] Real two-account Auth API signup; each profile is own-row only for reads
  and updates; account switching isolates local places/reviews/reports, drafts,
  query cache and GPS; no anonymous data attributed to real accounts.
- [ ] Password request, verified recovery, expired/used link, reload during
  recovery and protected-route lock; password update signs out.
- [ ] Google first login, same-tab navigation, cancellation, errors, repeat
  login, existing-email linking and Google-only password setup/deletion.
- [ ] Settings: display name persistence, logout confirmation, offline signout,
  wrong password/cancel deletion, successful disposable account deletion and
  profile cascade; unrelated account unaffected; stale session blocked.
- [ ] Offline/expired session, reconnect, multi-tab signout and account changes;
  no queued remote mutations or false live-data promises.
- [ ] Production PWA with normal worker: auth paths and callback cleanup,
  static-only cache, no auth/REST/functions responses, no forced update during
  authentication or dirty work; safe update when idle.
- [ ] Portrait/landscape, keyboard, touch and all A/B feature regressions.
- [ ] B6 hosted HTTPS: exact callback URLs, refresh/direct routes, email and
  Google login/recovery, security headers and restricted test audience.
- [ ] C5/C7 native system-browser callbacks, secure storage, cold start and
  Android integration; Phase D production data, retention, legal consent.
- [ ] Phase E actual login, registration, Google, profile/settings and recovery
  screenshots; use a non-identifying test account; no credentials in images.

See the [official roadmap](MOBILE_PWA_ANDROID_ROADMAP.md) for offline/security
sub-checklists and release gates. Manual acceptance is deferred by owner
decision, not marked passed. Do not publish a real-data service just because
the local account smoke test succeeds.

## Provider documentation

- [Supabase redirect URLs](https://supabase.com/docs/guides/auth/redirect-urls)
- [Supabase Google setup](https://supabase.com/docs/guides/auth/social-sign-in/auth-google)
- [Google Auth Platform audience](https://support.google.com/cloud/answer/15549945)
- [Supabase custom SMTP](https://supabase.com/docs/guides/auth/auth-smtp)
- [Supabase rate limits](https://supabase.com/docs/guides/auth/rate-limits)
- [Supabase signout](https://supabase.com/docs/guides/auth/signout)

Provider documentation reviewed 2026-12-23; check current limits and settings
again at deployment.
