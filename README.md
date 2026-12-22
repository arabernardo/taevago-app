# Taevago (UI-first, mock data)

Ionic Vue + Capacitor + TypeScript. No backend yet: restroom data comes from a local mock layer (saved to localStorage); the street basemap uses MapLibre and OpenFreeMap.

## Run
```bash
npm ci
npm run dev          # http://localhost:5173 (use the browser's mobile view)
npm run typecheck
npm test
npm run build
```
After pulling a change that updates `package.json` or `package-lock.json`, stop
the dev server, run `npm ci`, then restart it. If Vite reports
`Failed to resolve import "@capacitor/app-launcher"` in
`src/services/navigation.ts`, the locked dependency is already present:
`npm ls @capacitor/app-launcher` should report 6.0.4. Reinstall from the current
branch's lockfile rather than removing the import or upgrading Capacitor.

Native shells (later): `npx cap add ios` / `npx cap add android`, then `npm run build && npx cap sync`.
Add the iOS `NSLocationWhenInUseUsageDescription` text and the Android location permission before testing real GPS.

## What is in it
| Screen | File |
|---|---|
| Explore (interactive street map + list, filters, big TAE NA! button) | `src/views/ExplorePage.vue` |
| Place details (feature votes, reviews, still here?, report) | `src/views/PlaceDetailPage.vue` |
| Emergency mode (ranked possible CRs, next option, navigate) | `src/views/EmergencyPage.vue` |
| Add CR (duplicate check, validation) | `src/views/AddPlacePage.vue` |
| Profile (points, trust level, dev tools) | `src/views/ProfilePage.vue` |

## Street map and directions (A5.2–A5.7)

- Use Node.js 22 or newer for the locked MapLibre dependencies, then run `npm ci`.
- MapLibre GL JS 6.22.0 is pinned; the default OpenFreeMap Liberty style is
  `https://tiles.openfreemap.org/styles/liberty`. An optional public HTTPS
  `VITE_MAP_STYLE_URL` in a local environment file overrides the style.
- The map renderer and its web worker are built locally by Vite and loaded only
  when Map view mounts. Interactive street tiles require a network connection
  and supported browser graphics. OpenFreeMap receives normal tile requests for
  the displayed map area; this is separate from Taevago's local GPS handling.
- OpenFreeMap's public map service is currently free, with no API key required
  or uptime guarantee ([provider documentation](https://openfreemap.org/)).
  Network data, app hosting, database and routing are separate costs.
- MapLibre keeps the map's built-in attribution enabled. The existing sample
  restroom pins are **not** sourced from the basemap and must not be treated as
  real, verified toilets. Branded restroom pins and the reported-location dot
  use geographic coordinates. MapLibre groups nearby pins into numbered
  buttons locally; tap a group to zoom in, or choose from its members if it
  cannot split within maximum zoom. Pending restrooms have an amber dashed
  border and an unverified label. Groups use the current filtered results,
  without sending restroom data to the basemap provider or adding dependencies.
  A translucent geographic circle shows the selected straight-line search
  radius (300 m, 500 m, 1 km or 2 km), not a walking route or GPS accuracy.
  The location dot/label distinguish reported, mock and uncertain locations.
  Tap the recenter button to restore the entire current search area without
  requesting GPS again or resetting filters.
- Add CR defaults to the current GPS location; choose a map pin by tapping or
  using the map center, then confirm it. The proposed restroom must be within
  150 m of valid, fresh GPS (50 m or better accuracy); the existing development
  bypass never works in a release. The selected restroom coordinates and GPS
  coordinates are kept separate. Duplicate checking follows the confirmed pin
  and name. Cancel or use GPS instead if the map is unavailable; GPS refresh
  does not move a confirmed manual pin. Incomplete street details or lost
  connectivity prevent choosing/confirming a new map pin until a successful
  retry; the draft and form remain intact.
- **Take me there** on Details and Emergency opens Google Maps walking directions
  using the destination coordinates only. Web/PWA use a new-tab HTTPS link;
  Capacitor native uses the pinned App Launcher 6.0.4 HTTPS handoff (Android
  sync/device verification still in Phase C). No routing API key is required;
  the OS may use the installed Maps app or a browser. Maps chooses or asks for
  the starting point. Distances displayed inside Taevago are straight-line, not
  estimated walking time. Demo pins are not for real navigation.
- Pan/pinch/zoom use the map itself. Refresh location/places from the Map toolbar;
  pull-to-refresh remains on List to avoid conflicting with map gestures. A
  loading/error state offers List view without requiring the map renderer.
  After 5 seconds the map explains slow loading; after 20 seconds it stops
  waiting and offers retry. If the browser reports offline, an initial map load
  is skipped or canceled immediately. A previously loaded Explore map can
  retain available pins with a warning that street details may be missing.
  Retry is available after reconnection or partial map errors; it reloads the
  map around the latest search inputs, without refreshing GPS or resetting
  filters/selection. List and emergency search do not require street tiles.
- Local mock/demo queries and writes are allowed while offline, provided the
  app is already loaded, local storage works and required GPS is available.
  They are not live or synced records. Future server data will require online
  requests; B4 adds the local app-shell service worker (browser lifecycle verification remains B7).
  External walking directions still depend on Google Maps connectivity or its
  own available offline data.
- The style, TileJSON attribution and one Makati sample tile were fetched
  successfully during implementation. Browser/WebGL/mobile rendering and map
  gesture acceptance are deferred to the consolidated final tests.

## Emergency reliability (A6)

- Opening hours are interpreted in Philippine time (`Asia/Manila`), with
  daily, overnight, explicit 24-hour and optional weekday-specific schedules.
  A missing, invalid or ambiguous schedule is **Hours unknown**, never
  automatically open 24 hours. Old saved null hours remain intact and are
  treated as unknown; a fresh/reset demo has an explicitly reported 24-hour
  sample at p7. New submissions have unknown hours/confirmation date.
- Explore's **Open now (scheduled)** filter excludes unknown and closed
  schedules. Cards, Details and emergency suggestions re-evaluate availability
  as the shared clock changes, without GPS polling.
- **TAE NA!** ignores Explore filters and searches up to 3 km straight-line.
  It recommends up to five unique places in this order: scheduled open,
  closing within 30 minutes, then unknown hours. Known closed and hidden
  places and invalid locations do not qualify. Within each group, distance,
  access restrictions, pending status, low ratings and missing or 30-day-old
  confirmations influence ranking. The score is not a walking-distance estimate.
- A suggestion is tied to the exact GPS origin used for the search. Before
  opening directions the app rechecks fresh GPS, the selected suggestion and
  the current schedule. Users can refresh, see details, advance to another
  option or return to Explore when no option qualifies. The Google Maps handoff
  is unchanged. Actual access, holiday exceptions, reliable opening-hour
  collection and moderation of reports depend on future production data.
  A reported schedule is never a live availability guarantee.

## Branding assets (B3)

Taevago uses the approved Option A icon: a white location pin with a teal toilet
silhouette, on the primary brand color `#0f9d8a`. The favicon is configured in
`index.html` and the following public files are copied into the Vite build:

| File | Use |
|---|---|
| `public/favicon.ico` | Browser tab (16, 32 and 48 px ICO frames) |
| `public/icons/icon-1024.png` | Square master for future platform exports |
| `public/icons/icon-192.png` | PWA standard icon |
| `public/icons/icon-512.png` | PWA standard icon |
| `public/icons/maskable-512.png` | Opaque, padded PWA icon for launcher masks |

The generated PWA manifest references the 192/512 regular icons and the separate
512 maskable icon. The existing 192 icon is also the Apple touch icon. Reuse
the master for native Android launcher assets in C6. Browser/PWA/Android visual
checks are deferred to final acceptance.

## PWA setup (B1–B5)

Use Node.js 22 or newer and reinstall from the branch lockfile after pulling
new dependencies:

```sh
npm ci
npm run build
npm run verify:pwa
npm run preview
```

The pinned `vite-plugin-pwa@2.0.0` integrates with the existing Vite 5 build.
The production build creates `dist/manifest.webmanifest`, links it from the
HTML, and copies the approved icons. The manifest describes Taevago's name,
colors, app identity, standalone display, `/tabs/explore` launch route and
both phone orientations. Development does not generate or register a worker.

B4 explicitly registers the generated service worker only in secure
production web/PWA contexts (HTTPS or localhost). The Vite dev server and
Capacitor WebView do not register it. Registration failure does not prevent
normal online use. After a successful online load and completed cache setup,
the worker can serve the app UI offline, including known lazy-loaded routes.
An initial ever visit without internet cannot download the app. Browser
cache/storage can be cleared or evicted.

The app shows an offline notice when the browser reports disconnection;
Explore starts in List when launched offline, and existing map fallback
controls remain available. GPS-dependent searches still need a valid GPS fix.
Map tiles and external directions may not load. Emergency results show an
explicit offline freshness warning. Demo data and contributions remain local
(best-effort browser storage); they are not verified live restroom data and
are not synced to a server. No API/remote-map runtime cache or background sync.

B5 observes waiting worker updates and checks on visible resume/reconnection
and every 30 minutes while online/visible (one-minute cooldown). The update
prompt is not shown on first installation, in the dev server, or in Capacitor.
**Later** dismisses the current waiting version for this app session.
**Update now** asks the installed update to take control and refreshes only
after controller change, with an additional unsaved-work check. No forced
refresh on a failed check/message or activation timeout.

The prompt waits during Add CR, Emergency, unsaved cached form/pin drafts,
rating/report dialogs and pending writes. If work begins during activation,
the app asks again before refreshing after that work is resolved. Another
tab's activation never automatically reloads this tab; already-loaded code
can remain, but older lazy-loaded chunks may require a safe refresh.
Browser-initiated reload/close is outside this protection.

B6 covers HTTPS hosting and route fallback; B7 verifies actual installation,
offline cold launch and the two-version update flow. `npm run verify:pwa`
checks built cache inventory, known navigation routes and worker policy, not
actual browser cache/lifecycle. Always run `npm run build` before verification;
pulling source does not replace an old dist folder. For B7 use a production
preview on its own localhost origin/port (or HTTPS deployment), initially
load online, then serve a second distinct build at the same origin. The
first B5 deployment must be loaded before its client can show update prompts.
No paid provider or new account is required for this step.

Review `npm audit` before public release. Do not use `npm audit fix --force`
to upgrade the Vite/Capacitor toolchain without compatibility testing.

## Architecture rules
- **Pages never import a concrete data source.** They use `src/composables/queries.ts` (TanStack Query) which calls `src/repositories/index.ts`.
- `src/repositories/types.ts` = the contract. `src/repositories/mock/*` = today's implementation. Add `src/repositories/supabase/*` later and switch it in `repositories/index.ts` (env `VITE_DATA_SOURCE`).
- `src/components/MapView.vue` renders MapLibre + OpenFreeMap while retaining its `center`, `places`, `radiusM`, `selectedId` inputs and `select` event. The map lifecycle is managed in `src/composables/useMap.ts`; `show-list` is an additional fallback event.
- Business rules live in `src/constants/rules.ts` and `src/services/*` (scoring, emergency ranking, geo, time). They are pure functions with tests.
- The 150 m proximity rule, daily limit, 30-day review cooldown and "pending until 2 confirmations" are already simulated in the mock repositories. The real backend must enforce them server-side.

## Environments (A4)

| Command | Configuration | Developer controls | Data |
|---|---|---|---|
| `npm run dev` | `.env.development` (development) | Available | Local mock data |
| `npm run build && npm run preview` (also the web files bundled by Capacitor) | `.env.production` (demo) | Hidden and disabled | Separate local demo data |
| Real production (Phase D) | `VITE_APP_MODE=production` | Disabled | Requires a real backend; currently rejected |

The committed environment files contain only public settings. A shared `.env` copied from
`.env.example` can be kept, but do not set VITE_APP_MODE there. For local overrides use
`.env.development.local` or `.env.production.local` (ignored by Git); do not put secrets in VITE_ variables.

Demo builds request real foreground GPS, enforce the 150 m proximity rule and display
a sample-data notice on the main screens. Sample locations are not verified restrooms or
real navigation targets. Outside the mock data area, empty results are expected.
Changes made in development stay in the original `taevago.mock.v1` local storage key;
demo data uses `taevago.demo.v1`. Saved development preferences are ignored in demo builds.
The app rejects development mode in release builds and rejects unsupported data sources
at build time rather than silently falling back to mock production data.

## Location reliability (A5.1)

Taevago requests foreground location only, with a 15-second application wait limit.
A fix includes coordinates, the device's timestamp, reported accuracy in metres and
whether it is a development mock. A location is fresh for 60 seconds. Emergency
search needs accuracy of 150 m or better; Add CR, ratings and confirmations need
50 m or better. These are initial thresholds, separate from the existing 150 m
proximity rule. Refresh location if a fix expires or is too coarse. The location
signalling comes from the device and is not proof of presence.

The app refreshes on startup, returning to a visible browser tab, restoring a
cached page, and entering Emergency/Add CR. Rating and confirmation recheck
location when they submit. Details and reports remain available without GPS
(distance is shown as unavailable), and Explore warns about stale/coarse fixes.
No location tracking runs in the background. Native Android lifecycle/permissions
must still be verified in Phase C. Production preview requests real GPS; test in
a secure context (HTTPS or localhost). The mock data is not real navigation data.

## Dev tools (Profile tab, development only)
- Use mock location (Makati): on by default so mock places are always around you.
- Skip the 150 m rule: on by default. Turn it off to see the "too far" error.
- Reset mock data.

## Not built yet (on purpose)
Mandatory authentication UI, shared restroom database, photo upload and moderation, push, i18n (English/Filipino).

## Phone frame on desktop

When you run local development on a desktop browser (window wider than 600px, with a mouse), the app is shown inside a centered
430px phone-sized frame automatically, so you do not need DevTools device mode. Demo/release builds never show the frame.

- Styles: `src/theme/phone-frame.css`, switched on in `src/main.ts`.
- Turn it off for one visit: add `?frame=off` (for example `http://localhost:5173/?frame=off`).
- It never applies to native iOS/Android builds or to a real phone browser.
- To remove it permanently, delete the `web-phone-frame` block in `src/main.ts` and the CSS import.


## Planned user guide (Phase E)

The roadmap tracks an illustrated, nontechnical `docs/USER_GUIDE.md` with
actual versioned phone screenshots in `docs/user-guide/screenshots/`, captured
during consolidated acceptance after the UI stabilizes. The guide will cover
web/PWA/Android installation, permissions, Explore, Emergency, walking
directions, Add CR, ratings/reports, Profile and troubleshooting. It is planned,
not yet published; refresh it for production accounts and verified data before
release. See [the official roadmap](docs/MOBILE_PWA_ANDROID_ROADMAP.md).

## Supabase accounts foundation (B5A, in progress)

Create a dedicated Supabase project and enable verified email/password registration.
In the repository root, create the ignored `.env.local` file with:

```dotenv
VITE_SUPABASE_URL=https://YOUR_PROJECT_REF.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_YOUR_PUBLIC_KEY
```

Use the actual project URL and publishable key from the dashboard. Never use the
secret/service-role key or database password in VITE_ variables. The new
`src/config/supabaseConfig.ts` validator checks the public configuration without
printing rejected credentials. The SDK is pinned to 2.120.1 in the committed lockfile
(Node 22+). The shared lazy client is in `src/services/supabase.ts`; it uses PKCE,
persistent sessions and automatic token refresh. Callback handling is deferred to the
later auth steps. Production builds now require valid public configuration in `.env.local`
or environment variables. Restart Vite after changes. Run `npm ci`, `npm run typecheck`,
`npm test`, `npm run build`, and `npm run verify:pwa`. B5A.2 local verification passed (5/5 user checks).
The existing app still uses local mock data and has no mandatory authentication;
do not deploy it as an authenticated demo until B5A is complete.

### Profiles (B5A.3)

See [database setup](supabase/README.md) for the versioned profiles migration and rollback-only RLS test. Apply to the dedicated development project before authentication service integration. Database migration and security verification accepted (10/10 user checks).

### Auth state foundation (B5A.4)

`src/services/auth.ts` wraps SDK session restoration, auth subscriptions, email/password registration/login and local signout. `src/stores/auth.ts` owns UI session state, safe error messages, single initialization and subscription cleanup. B5A.4 local verification accepted (6/6). Local session state is not server authorization; verification, callbacks, expiry, account-specific cache cleanup and route enforcement remain later B5A tasks. Run `npm run go:preview` to execute frontend verification; implementation environment lacks registry access.

### Welcome preview (B5A.5)

Open `/welcome` on the development or preview origin to inspect the account-first welcome page. B5A.5 accepted (5/5). Create an account opens the real registration form; Log in opens the real login form. There is no guest button. Existing demo startup remains `/tabs/explore` until B5A.10 enforces authentication; do not deploy this intermediate state. GPS startup/resume and app-update prompts are suppressed on the staged auth routes. Existing PWA launch route remains unchanged. Legal links wait for actual legal content. Run `npm run go:preview`; welcome automated checks accepted; visual acceptance deferred.

### Registration (B5A.6)

`/register` uses the auth store and the real Supabase signup service. Test accounts only: email confirmation must remain enabled. The form validates name/email/password/confirmation and requires explicit development-preview acknowledgement (not legal consent). Full legal documents and actual consent are release blockers; Google sign-in and callback handling are later steps. No public deployment. Signup may create real auth/profile rows and send email; use a designated test account and respect provider email limits. No core-route unlock is performed. B5A.6 accepted (5/5 user checks).

### Login (B5A.7)

Open `/login` to use the real email/password login form with a verified test account. It restores an existing session, handles errors and offline attempts, and navigates to `/tabs/explore` only when a verified, non-expired local session is available and recovery is not pending. It does not yet enforce protected routes globally; callback handling, recovery, Google sign-in, account isolation and full session policy are later steps. No public deployment. Run `npm run go:preview`; automated execution pending local verification.

### Email confirmation (B5A.8)

Keep Confirm email enabled and the default Supabase confirmation email template (ConfirmationURL). Allow exact localhost `/auth/callback` URLs on the development and preview origins. Register using a designated test email, open the link in the same browser/device/origin, then log in. The callback exchanges a single PKCE code, removes query/hash from history and signs out the temporary verified session before showing success. No arbitrary redirect or implicit access token is accepted. If exchange fails, confirmation may nevertheless have succeeded at Supabase; try login first. Resend via `/verify-email` (60-second in-memory cooldown, provider limits still apply). Resend may not recreate a missing PKCE verifier; use email/password login after confirmation or restart signup as appropriate. Do not change email templates to token-hash flow for this implementation. Actual mail delivery, same-browser callbacks and hosted redirect verification remain pending. Password recovery and OAuth callback routing are subsequent steps; no public deployment yet. B5A.7 accepted (5/5 user checks).

### Password recovery (B5A.9)

Use `/forgot-password` to request a reset and `/reset-password` for the PKCE callback. Allow exact localhost reset-password URLs (5173 and 4173) and retain the default recovery email template. Open the email in the original browser/origin. Recovery locks ordinary login continuation, uses an in-memory 10-minute password-update grant and a non-secret persistent recovery marker; after reload sign out and request a new link. The password is never persisted by the form. Successful update signs out and requires a new login. Provider errors on email request use neutral wording; actual delivery is unverified. This is a staged UI restriction, not server authorization or global route protection. Full provider and automated verification pending; B5A.8 local checks accepted.

### Mandatory authentication (B5A.10)

Root entry now restores auth before navigation; signed-out users see Welcome, direct protected links go to Login with an allowlisted return path, and eligible sessions enter Explore. App entry installs repository checks, and losing eligibility unmounts protected UI, clears queries and invalidates GPS requests. Existing local mock database is still shared on the device until B5A.12; do not test with private contributions or publicly deploy. In-flight mock writes cannot be cancelled by the outer wrapper. Server RLS and production data authorization remain Phase D. Legal pages await content. B5A.9 accepted (5/5); B5A.10 accepted (5/5 user checks).

### Persistent sessions (B5A.11)

Supabase owns session persistence and token refresh; no separate token copy is stored by Taevago. Foreground/resume/reconnect checks use SDK getSession, deduplicate requests and throttle ordinary checks to 30 seconds; near expiry checks begin within 60 seconds. Valid local sessions survive transient failures until actual expiry; expired or recovery sessions remain blocked. SDK auth events win over older reconciliation results. Installed PWA launch now uses `/` (existing manifest id unchanged). Web SDK storage is accessible to same-origin JavaScript, so XSS can expose tokens: avoid untrusted HTML/scripts, do not log session objects, use HTTPS and review CSP before deployment. Native secure storage is C5. Full offline policy B5A.15 and persistent account isolation B5A.12 remain pending; no public deployment. Automated execution pending local verification.

### Account profile and local isolation (B5A.12)

Profile reads the signed-in user's display_name from public.profiles through RLS. Email and verified status come from Auth. Demo points and contributions start at zero and persist under a separate per-account key (`taevago.demo.v1.account.<id>` or development equivalent). Legacy anonymous keys remain untouched; no migration or attribution. Demo reviews, reports, places and confirmations remain local, not shared. Identity is checked before and after repository awaits, and cache/GPS/filter state is cleared on account transitions. Same-origin browser storage is not a security boundary and simultaneous same-account tabs may overwrite local changes; no private or production data should be stored here. B5A.11 accepted (314 tests, 5/5). B5A.12 execution pending local verification.

### Account management (B5A.13)

Profile contains logout and permanent deletion controls. Logout preserves per-account local demo data. Deletion requires password and DELETE confirmation; `supabase/functions/delete-account/index.ts` verifies the bearer user and reauthenticates using a separate non-persistent client, revokes refresh sessions, then deletes only that Auth user (profile cascades). Deploy the function to the dedicated development project with JWT verification enabled; see `supabase/functions/delete-account/README.md`. No privileged key belongs in frontend env. Successful deletion removes both demo-mode keys on this origin, retains a non-secret tombstone to block stale sessions, and returns to Welcome. Other browsers/devices, anonymous records, provider backups and logs are not erased by this operation. Existing access JWTs may remain valid until expiry; production RLS must check account existence. Google-only reauthentication is deferred to B5A.14; live deployment and deletion tests pending. B5A.12 accepted (6/6 including 15/15 live).

### Google sign-in (B5A.14)

Web/PWA only. Configure Google OAuth Web application credentials in Google Cloud and Supabase Auth > Providers > Google. Google authorized redirect URI is the project's `/auth/v1/callback` URL shown by Supabase. Supabase Redirect URLs must allow `http://localhost:5173/auth/google-callback` and `http://localhost:4173/auth/google-callback` exactly. Use Google Auth Platform Testing audience with explicit test users; do not publish until legal content is ready. No Google client secret in VITE variables. The app uses PKCE and a same-tab, single-consumption 10-minute non-secret attempt marker; callback parameters are removed before exchange. Verified Google identities retain the session and enter the safe internal destination. Google-only account deletion uses the existing verified-email password reset to establish a Taevago password before password-confirmed deletion; test this flow, never enter Google password. Native callbacks C5, hosted B6. B5A.13 accepted 24/24. B5A.14 automated and live provider verification pending.

### Account settings refinement (B5A.14 follow-up)

Successful ordinary login and restored eligible sessions enter Explore automatically (existing safe deep-link return preserved). Profile gear opens protected `/settings`, containing display-name editing via existing own-row RLS, logout, deletion and developer tools. Deletion is clearly labeled but not promoted on Profile. No server redeploy needed. Other auth screens remain unchanged. Local verification pending.
