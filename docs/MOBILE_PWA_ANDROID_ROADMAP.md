# Taevago — Mobile Web, PWA & Android Readiness Review

Repository: [arabernardo/taevago-app](https://github.com/arabernardo/taevago-app)  
Reviewed commit: `f0789864de6a499f8a499525c10deafef59ed1f1`

## Current progress — 2026-12-22

The original audit below is retained as historical context; the roadmap reflects subsequent decisions and user-reported acceptance results.

| Phase | Status |
|---|---|
| A1 — Baseline | Completed |
| A2 — Mobile layout | Completed (21/21 acceptance tests) |
| A3 — Mobile controls | Completed (A3 and A3.1.1 accepted by user) |
| A4 — Environment settings | Completed (30/30 user acceptance checks) |
| A5 — GPS and real maps | A5.1–A5.7 implemented; automated verification passed (140/140); manual acceptance deferred |
| A6 — Emergency reliability | Implemented; automated verification passed (164/164); manual acceptance deferred |
| A7 — Physical phone browser testing | Deferred to consolidated acceptance |
| B — PWA and Vercel | B1–B5 implemented; automated update/offline checks passed; B5A.1 accepted (7/7 user checks); B5A.2 accepted (5/5 user checks); B5A.3 accepted (10/10 user checks); B5A.4 accepted (6/6 user checks); B5A.5 accepted (5/5 user checks); B5A.6 accepted (5/5 user checks); B5A.7 accepted (5/5 user checks); B5A.8 accepted (user verification after TS fix); B5A.9 accepted (5/5 user checks); B5A.10 accepted (5/5 user checks); B5A.11 accepted (314 tests, 5/5); B5A.12 accepted (6/6 including 15/15 live); B5A.13 accepted (24/24 live and automated); B5A.14 configuration accepted (17/17), localhost Google sign-in smoke test passed (6/6 plus normal PWA login); B5A.15 implemented (345 tests); B5A.16 automated security/regression passed (391 tests, typecheck/build/PWA artifact checks); live OAuth, two-account API and offline browser/device acceptance deferred |
| C — Capacitor Android | Pending |
| D — Production data and moderation | Pending |
| E — User guide with screenshots | Planned; capture during consolidated acceptance and finalize before release |

## Assumptions

- Keep Ionic Vue and TypeScript, with one shared codebase for web, PWA and Android.
- Preserve existing design and functionality.
- Target the Philippines initially; introduce Supabase Auth and profiles in B5A before Vercel; shared restroom data remains Phase D.
- Support offline application loading, with internet required for live features.
- Prioritize direct Android installation before Play Store publishing.
- Retain mock data for development and explicitly labeled demos.
- Continue implementation without pausing for per-phase manual acceptance from A5.1 onward; run typecheck, automated tests and build as changes are made. Preserve all manual checklists and consolidate them into one final acceptance pass before release. Earlier A1–A4 acceptance results remain recorded.
- B3 icon artwork and favicon prioritized before A5.2; user selected Option A (toilet inside a location pin). Reuse the approved artwork for PWA and Android branding.

## 1. Executive summary

The project is already mobile-first. Capacitor is configured, but the Android package and generated Android project are missing. PWA support, real maps, shared data, authentication and moderation are not implemented. The main risks are unreliable location and availability information, not the choice of frontend framework. No rewrite is recommended.

## 2. Project overview

Taevago is a community-powered public restroom finder with nearby search, filters, emergency recommendations, restroom details, reviews, confirmations, reports, new restroom submissions and contribution points.

| Screen | File |
|---|---|
| Explore | src/views/ExplorePage.vue |
| Emergency (TAE NA!) | src/views/EmergencyPage.vue |
| Details | src/views/PlaceDetailPage.vue |
| Add CR | src/views/AddPlacePage.vue |
| Profile | src/views/ProfilePage.vue |

### Technology

| Technology | Declared version | Meaning |
|---|---|---|
| Vue | 3.5 | Builds interactive screens. |
| Ionic Vue | 8.3 | Provides mobile-friendly controls and navigation. |
| Capacitor | 6.1 | Packages web files into native apps. |
| Capacitor Geolocation | 6.0 | Retrieves device location. |
| TypeScript | 5.5 | Adds code checks to JavaScript. |
| Vite | 5.4 | Runs and builds the website. |
| Pinia | 2.2 | Shares application state between screens. |
| TanStack Vue Query | 5.59 | Manages data requests and caching. |
| Vue Router | 4.4 | Navigates between pages. |
| VeeValidate / Zod | 4.13 / 3.23 | Validate form inputs and data. |
| Ionicons | 7.4 | Supplies icons. |
| Vitest / jsdom | 2.1 / 25 | Run automated tests in a simulated browser. |

### Architecture

Screens and components → `src/composables/queries.ts` → `src/repositories/index.ts` → mock repositories → localStorage. Future Supabase repositories can implement the contracts in `src/repositories/types.ts`.

A repository separates data access from screens. Mock data is artificial test information. LocalStorage saves information on the current device. Supabase provides an online database, accounts and storage.

Business rules live in `src/constants/rules.ts` and `src/services/`. The mock implementation simulates proximity checks, contribution limits, review cooldowns and confirmations.

### Running the project

```bash
npm ci
npm run typecheck
npm test
npm run build
npm run dev
# Optional: npm run preview
```

The development site normally runs at http://localhost:5173. Localhost refers to the device running the software. The build produces `dist/`, which can be hosted as a website or bundled into Android. npm ci installs the exact locked dependency versions.

## 3. Mobile compatibility audit

Already present: Ionic mobile page structure, bottom tabs, touch actions, pull-to-refresh, mobile dialogs, viewport configuration, geolocation, native platform detection, shared theme and persistent settings.

### Visual and usability findings

| Priority | Finding | Recommended fix | Files |
|---|---|---|---|
| Medium | Desktop frame activates at 600px and uses a fixed 430px width, including potentially landscape phones, tablets and installed PWAs. | Make it optional for development and disable for touch-oriented devices and standalone apps. | src/main.ts, src/theme/phone-frame.css |
| Medium | Viewport disables zoom. | Remove maximum-scale and user-scalable restrictions. | index.html |
| Medium | Placeholder map has fixed 320px height and 34px markers. | Use flexible height, larger touch areas and eventually marker grouping. | src/components/MapView.vue |
| Medium | Fixed emergency button uses a 110px spacer. | Reserve space based on actual button height and safe areas. | src/views/ExplorePage.vue |
| Low | Feature descriptions use hover-dependent title attributes. | Add visible or tap-accessible descriptions and accessible labels. | src/components/PlaceCard.vue, src/components/MapView.vue |
| Test | Keyboard may cover form fields or modal inputs. | Test scrolling and resizing. | src/views/AddPlacePage.vue, src/components/RateModal.vue, src/components/ReportModal.vue |
| Test | Long names, small controls and crowded filters. | Improve wrapping, touch targets and narrow-screen layout. | src/components/PlaceCard.vue, src/components/StarRating.vue, src/components/FeatureChips.vue, src/components/FilterSheet.vue |
| Test | Large emergency text and icon-only filter button. | Responsive text and accessible button description. | src/views/EmergencyPage.vue, src/views/ExplorePage.vue |

A viewport is the visible screen area. Responsive design adapts to screen sizes. A touch target is the tappable area of a control. A safe area avoids system bars and camera cutouts. Accessibility makes the application usable by people with different abilities.

### Functional findings

| Priority | Finding | Recommended fix | Files |
|---|---|---|---|
| Critical | Fake Makati location enabled by default. | Restrict mock location to development/demo; ignore persisted demo settings in production. | src/stores/settings.ts, src/services/location.ts, src/views/ProfilePage.vue |
| High | Location can become stale; accuracy and timestamp are not stored. | Refresh before emergency search and contributions, and on app resume; track accuracy and age. | src/services/location.ts, src/stores/location.ts, src/App.vue, src/views/EmergencyPage.vue, src/views/AddPlacePage.vue |
| High | Generic permission error; some actions assume loc.position exists. | Distinguish denial, disabled GPS, timeout and poor accuracy; provide retry/manual browsing; guard submissions. | src/services/location.ts, src/stores/location.ts, src/views/ExplorePage.vue, src/views/EmergencyPage.vue, src/components/RateModal.vue, src/views/PlaceDetailPage.vue |
| Critical for public release | Map is a styled grid, not a real map. | Replace internals while preserving props/events; use list-first as an interim option. | src/components/MapView.vue, src/views/ExplorePage.vue |
| High | Walking time uses straight-line distance and assumed speed. | Label rough estimates, later use walking-route distances; say recommended nearby option rather than closest. | src/services/geo.ts, src/services/emergency.ts, src/components/PlaceCard.vue, src/views/PlaceDetailPage.vue, src/views/EmergencyPage.vue |
| High | window.open with _system does not guarantee external map launch in Capacitor. | Shared platform-aware navigation with fallback. | src/views/EmergencyPage.vue, src/views/PlaceDetailPage.vue, src/services/geo.ts, new src/services/navigation.ts |
| Critical for public release | Data is device-local; storage errors are silently ignored. | Use shared Supabase database and surface save failures; keep local preferences separately. | src/repositories/mock/db.ts, src/repositories/mock/config.ts, src/repositories/index.ts, src/composables/usePersistedRef.ts |
| High | Dev tools expose fake GPS, proximity bypass and reset. | Restrict to development/demo and enforce rules server-side. | src/views/ProfilePage.vue, src/stores/settings.ts, src/repositories/mock/config.ts |
| High | Missing hours mean 24/7; device timezone used. | Distinguish open, closed and unknown; use Philippine time, day-specific hours and refresh availability. | src/services/time.ts, src/services/placeView.ts, src/services/emergency.ts, src/types/index.ts, src/views/AddPlacePage.vue |
| Critical for public release | Fixed mock identity and no real moderation. | Add mandatory authentication (B5A) and moderation (D5); this supersedes the original anonymous-browsing proposal. | src/repositories/mock/MockOthers.ts, src/repositories/mock/config.ts, src/repositories/index.ts, src/views/ProfilePage.vue, src/components/ReportModal.vue |

GPS determines geographical position. The TypeScript non-null assertion (!) does not guarantee a value exists at runtime. An Android intent asks Android to perform an action such as opening Maps. Authentication verifies identity; moderation reviews inappropriate or incorrect content.

No major desktop-only interface, Windows filesystem dependency or hardcoded backend URL was identified in the reviewed code. The fixed mock coordinates are a concern. Browser storage works in Android WebView (an embedded browser), but is not a shared database. Photo uploads are not implemented.

## 4. Phase A — Mobile browser

### A1. Establish baseline (30–60 minutes)
- [x] Baseline accepted.
- [x] Run npm ci, typecheck, tests, build and dev.
- [x] Working branch: feat/mobile-readiness.
- Files: package.json, package-lock.json, vite.config.ts.

### A2. Fix viewport and frame (30–60 minutes)
- [x] Accepted by user: all 21 tests passed, including modal scrolling, report validation, zoom, production preview and build.
- [x] Remove zoom restrictions in index.html.
- [x] Improve frame detection in src/main.ts and src/theme/phone-frame.css.
- Shared responsive spacing: no additional global CSS change required for accepted A2.

### A3. Improve mobile controls (completed)
- [x] A3.1 — Responsive map height, accessible 44 px map pins: src/components/MapView.vue.
- [x] A3.1.1 — Adaptive full-height map, selected card and deselection: src/components/MapView.vue, src/views/ExplorePage.vue.
- [x] A3.2 — Text wrapping and visible restroom feature labels: src/components/PlaceCard.vue.
- [x] A3.3 — Touch-friendly ratings: src/components/StarRating.vue.
- [x] A3.4 — Touch-friendly feature controls: src/components/FeatureChips.vue.
- [x] A3.5 — Persistent emergency footer: src/views/ExplorePage.vue.
- [x] User confirmed all A3 and A3.1.1 acceptance tests passed.

### A4. Separate development, demo and production (completed)

- [x] A4.1 — Review existing environment, mock data, GPS, persisted settings and developer tools.
- [x] A4.2 — Commit public-only .env.development and .env.production; document .env.example; ignore local override files.
- [x] A4.3 — Centralize and validate configuration: src/config/environmentPolicy.ts, src/config/environment.ts, env.d.ts, vite.config.ts.
- [x] A4.4 — Hide and guard developer tools/reset in demo builds: src/views/ProfilePage.vue, src/repositories/index.ts, src/main.ts.
- [x] A4.5 — Ignore saved fake GPS/proximity settings outside development; independently guard location and mock bypass: src/stores/settings.ts, src/services/location.ts, src/repositories/mock/config.ts.
- [x] A4.6 — Keep mock data explicit, isolate demo storage, label main screens and reject unsupported sources: src/repositories/index.ts, src/repositories/mock/db.ts, src/components/DemoNotice.vue, five main view files.
- [x] A4.7 — Automated verification: npm run typecheck, npm test (25/25, including nine A4 tests), npm run build; three intentionally invalid release builds rejected.
- [x] A4.7 — User/browser acceptance: all 30 reported checks passed (configuration 3, tools 7, GPS/settings 4, data/labels 7, regression 9).

| Feature | Local development | Demo release (web/PWA/Capacitor) |
|---|---|---|
| VITE_APP_MODE | development | demo |
| VITE_DATA_SOURCE | mock | mock |
| Fake Makati GPS | Optional, default on | Always off |
| Proximity bypass | Optional, default on | Always off |
| Reset and developer controls | Available | Hidden and guarded |
| Desktop phone frame | Available | Disabled |
| Restroom data | Local mock, taevago.mock.v1 | Labeled local sample data, taevago.demo.v1 |
| Real production | Not implemented | Blocked until Phase D |

An environment variable is a build setting. Only public settings belong in VITE_ variables. Real production (VITE_APP_MODE=production) and the unimplemented Supabase source fail with a clear configuration error. Demo builds request real foreground GPS but the sample restroom data is not suitable for real navigation. A5.1 below implements GPS permission and fresh-location improvements.

#### A4 acceptance
- [x] Development: phone frame and all three developer tools still available; fake GPS and bypass default on in a fresh profile.
- [x] Development: toggling GPS requests real location; disabling bypass enforces the 150 m rule; preferences persist after reload.
- [x] Development: reset affects only the development mock database.
- [x] Release preview: main screens show sample-data warning; Profile has no developer tools or reset; desktop phone frame does not appear.
- [x] Release preview: saved development flags do not enable fake GPS or bypass; real location (or a permission error) is shown.
- [x] Release preview: demo and development data remain separate, and mock results are never presented as verified locations.
- [x] Regression: map/list layout, emergency footer, tabs, filters, rating, reports, Add CR and portrait/landscape remain usable.
- [x] Confirm TypeScript/tests/build locally and push no unrelated changes.

Files and tests are described in README.md. No new dependencies. A4 accepted based on user-reported verification; A5.1 is implemented; manual acceptance is deferred to the final consolidated pass.

### A5.1. Improve GPS (implemented; manual acceptance deferred)
- [x] Handle permission denial, disabled location, timeouts, invalid/unavailable fixes and retries: src/services/location.ts, src/services/errors.ts.
- [x] Track device timestamp and reported accuracy; reject stale/poor fixes for GPS-dependent actions; deduplicate requests and ignore outdated mock/real responses: src/stores/location.ts, src/types/index.ts.
- [x] Refresh on startup, browser visibility return, restored navigation, emergency entry and Add CR entry; expose retry and warnings: src/App.vue, src/views/EmergencyPage.vue, src/views/AddPlacePage.vue, src/views/ExplorePage.vue, src/components/LocationNotice.vue.
- [x] Guard new place, review and confirmation submissions; retain GPS-independent details, reviews and reports: src/views/AddPlacePage.vue, src/components/RateModal.vue, src/views/PlaceDetailPage.vue, src/composables/queries.ts, src/repositories/types.ts, src/repositories/mock/MockPlaceRepository.ts, src/services/placeView.ts.
- [x] Automated verification: 49/49 tests (25 existing, 21 GPS service/store, 2 query integration, 1 GPS-independent detail); TypeScript and production build passed.
- [ ] User/browser acceptance (below): deferred by user to final consolidated testing. Native permission/resume behavior must also be tested after Phase C implementation; no native lifecycle dependency added here.

Initial policy (tunable after device tests): a fix expires at 60 seconds. Emergency search needs reported accuracy of 150 m or better; adding, reviewing and confirming need 50 m or better. The existing 150 m proximity rule remains separate. Accuracy is the device's uncertainty estimate, not proof of presence. Explore may still show nearby results for a stale/coarse fix with a warning; emergency search has no stale or mock fallback in demo. Detail links, viewing reviews and reporting work without GPS; distances are then unavailable. Manual map location picking remains A5.5. A 15-second application timeout bounds the foreground wait, including on Capacitor 6 Android (which ignores the native single-fix timeout). A late result cannot overwrite a newer result. A2/A3 layout, A4 demo restrictions and sample-data warnings remain unchanged.

#### A5.1 acceptance (deferred to final testing)
- [ ] Development: default mock GPS loads sample places, toggle to real GPS works and switching back restores mock data location.
- [ ] Browser permission denied shows an actionable error; allow access and retry recovers.
- [ ] Simulated precise GPS (e.g. 20 m) retrieves nearby sample places around Makati.
- [ ] Simulated coarse GPS (e.g. 100 m) allows emergency search but blocks location-dependent contributions.
- [ ] Simulated very coarse GPS (e.g. 300 m) blocks emergency search with a retry message and warns in Explore.
- [ ] After 60 seconds without refreshing, stale-location message appears; refresh restores valid actions.
- [ ] Returning to the browser tab triggers a new location request; emergency/Add CR entry refreshes location.
- [ ] Add CR shows coordinates/accuracy or mock label, disables Submit for missing/stale/inaccurate location and accepts a valid fresh pin.
- [ ] Rating and confirmation block bad GPS, show refresh/retry and accept valid fresh GPS; existing proximity limit still applies when bypass is off.
- [ ] With permission denied, direct detail link, reviews and report continue working; distance is unavailable. GPS refresh does not discard a rating/report draft.
- [ ] Development vs release settings, demo warning, map/list, filters, modal validation, portrait/landscape and emergency footer still work.
- [ ] Typecheck, 49 automated tests and production build pass locally.

### A5.2. Real map integration — MapLibre GL JS + OpenFreeMap (implemented; manual acceptance deferred)

Decision: use MapLibre GL JS (free open-source renderer) with OpenFreeMap (public street-map service) for the initial release, subject to device and Philippine coverage testing. Target map-display budget: PHP 0/month, not a guarantee of future pricing or uptime. Routing, hosting, database and other services are separate.

| Option | Assessment |
|---|---|
| MapLibre + OpenFreeMap | Preferred; no API key or published map-view quota; no guaranteed uptime |
| Leaflet + OpenStreetMap | Lightweight; public OSM tile servers have usage restrictions |
| Mapbox | Managed alternative; metered beyond free allowance |
| Google Maps JavaScript | Familiar interface; metered beyond free allowance |
| MapLibre + MapTiler | Paid managed fallback; check commercial terms |

Pricing and terms must be rechecked before launch: [OpenFreeMap](https://openfreemap.org/), [Mapbox](https://www.mapbox.com/pricing/), [Google Maps](https://developers.google.com/maps/billing-and-pricing/pricing), [MapTiler](https://www.maptiler.com/cloud/pricing/). Preserve required map attribution.

- [x] Install maplibre-gl 6.22.0 (pinned), update package.json and package-lock.json; Node.js 22+ recommended for the locked dependency engines.
- [x] Replace placeholder internals in src/components/MapView.vue while preserving center, places, radiusM, selectedId and select event. Basic geographic pins, location dot, pan/pinch and zoom controls are present; clustering remains A5.3.
- [x] Create src/composables/useMap.ts and src/config/map.ts; configure optional HTTPS style URL in .env.example and env.d.ts. Default OpenFreeMap Liberty, local Vite-built worker, lazy renderer import.
- [x] Preserve A3.1.1 layout, selection card, emergency footer and list mode; use container resize observer and cleanup on unmount, refresh toolbar instead of competing map pull gesture.
- [x] Initial loading deadline, graphics-error retry/list state and partial-tile notice; full map network and recovery work completed in A5.7.
- [x] Verify typecheck, production build, 64/64 automated tests (49 previous + 7 map config + 8 map lifecycle), production asset delivery, live style JSON, attribution TileJSON and one Makati sample vector tile.
- [ ] Consolidated manual acceptance: verify rendered streets in Philippine sample area, marker positions and selection/clear, zoom controls, pinch/pan, list switch, map refresh, filters, attribution, empty state, retry, adaptive portrait/landscape layout and existing emergency footer on web and Android.
- Map tiles require supported browser graphics and internet. The real basemap does not make the sample CRs real or verified. OpenFreeMap receives ordinary tile requests for the displayed map area. No paid API key or offline bulk downloads added.

### A5.3. Restroom markers and clustering (implemented; manual acceptance deferred)

- [x] Reuse approved Option A icon on 46px individual restroom buttons, with selected styling and an amber dashed border/unverified label for pending restrooms.
- [x] Use MapLibre's local clustered GeoJSON source, 48px grouping radius and 48px numbered group buttons. No new dependency, API key, paid service or restroom-data request to the basemap provider.
- [x] Tap a group to zoom toward its members. If it cannot split within the maximum map zoom, show a scrollable chooser with up to 100 group members and a link to the List view when more are available.
- [x] Individual pins and group members use the existing selection event; the existing search results, selected card, location dot, filters, emergency action, adaptive layout and list fallback are retained.
- [x] Source data updates when filtered results change; deduplicate tile copies, reject obsolete source revisions and cancel old group lookups on filtering, map movement or renderer cleanup. Selection alone does not refit the camera.
- [x] Typecheck, production build and 72/72 automated tests (64 previous + 4 marker-data + 4 group/lifecycle tests). Smoke-check installed clustering engine with identical points, group count/revision, expansion zoom and leaf lookup.
- [ ] Consolidated manual acceptance: inspect branded pins and pending/selected states on portrait and landscape; tap/click and keyboard-select pins; pan/zoom/pinch to merge/split numbered groups; verify overlapping-coordinate chooser, close and List fallback; apply/reset filters, zero results and selection state without unwanted camera resets; check attribution, location dot, emergency action and map/list switches on web and Android.

Files: src/components/MapView.vue, src/composables/useMap.ts, src/composables/restroomMarkers.ts, src/composables/restroomMarkers.test.ts, src/composables/useMap.test.ts, README.md. Existing ExplorePage.vue interface is unchanged. The pins still represent demo/sample data until the production repository phase.

### A5.4. Search radius and current location (implemented; manual acceptance deferred)

- [x] Draw a translucent teal search-area polygon with a visible outline using MapLibre's local GeoJSON source (96 geographic segments, same Earth radius as haversineM). The boundary represents straight-line search distance, not walking distance or GPS accuracy.
- [x] Display the selected radius (300 m, 500 m, 1 km or 2 km); update the overlay and existing location dot/camera when the search radius or GPS coordinates change, even with zero results.
- [x] Distinguish reported (blue), mock (purple), and uncertain/refreshing (amber) locations with both color and text; reuse the existing location store and GPS safeguards. Existing location notices and refresh remain available.
- [x] Add an accessible 44px recenter button, restoring the entire search area around the existing fix without requesting GPS again, resetting filters, changing the selected restroom, or rebuilding clusters. A group chooser is closed when recentering.
- [x] Keep map pan/pinch, filter/selection updates and layout resize independent of recentering. If updating the latest boundary fails, offer retry and List view instead of displaying an incorrect search radius.
- [x] Typecheck, production build and 85/85 automated tests (72 previous + 6 radius geometry + 5 map lifecycle + 2 MapView UI tests). Installed MapLibre GeoJSON tiling smoke check passed for all four radii and dateline wrapping.
- [ ] Consolidated manual acceptance: verify the radius boundary and label for all four distances, GPS/ mock/uncertain labels and dot colors, refresh movement, empty results, pan/pinch and recenter, filter/selection preservation, clustering and attribution, narrow portrait and landscape touch layout, and loading/error list fallback on web and Android.

Files: src/config/map.ts, src/services/geo.ts, src/composables/useMap.ts, src/components/MapView.vue, src/views/ExplorePage.vue, src/config/map.test.ts, src/composables/useMap.test.ts, src/components/MapView.test.ts, README.md. No new packages, GPS polling, native permission, API key, or separate map service. The existing src/stores/location.ts already supplies the position and quality status, so it does not need changes.

### A5.5. Map-based Add CR location picker (implemented; manual acceptance deferred)

- [x] Keep GPS as the default/fallback; open an inline map picker only when the user chooses to edit a pin. Show the reported GPS dot, the proposed restroom pin and the existing 150 m contribution boundary. Tap the map (or pan/keyboard-navigate and use map center), then explicitly confirm, cancel or use GPS instead.
- [x] Keep an unconfirmed draft separate from the submitted pin, preserve form fields and close the picker on navigation. Map loading/graphics failure offers retry/cancel; the GPS-only form remains available without map tiles.
- [x] Show pin coordinates and distance from GPS. Confirm and Submit require valid coordinates, a fresh GPS sample (under 60 seconds, accuracy 50 m or better), and a target within 150 m unless the existing development-only proximity bypass is enabled. GPS refresh never silently moves a confirmed map pin; revalidate against the latest fix.
- [x] Send the confirmed restroom location as input.location and the actual validated GPS separately as userLocation. Recheck proximity at the action boundary and in the mock repository; invalid coordinates cannot bypass validation. Keep the existing server-side proximity requirement for the future production repository.
- [x] Search for duplicate restrooms around the confirmed pin, not GPS; associate each result with the exact trimmed name and pin, block Submit while checking or on failure, and reset acknowledgement on changed inputs/results. Preserve the existing repository duplicate rule, retry, rate limits, points and pending status.
- [x] Typecheck, production build and 104/104 automated tests (85 previous + 6 pin-state + 3 map picker lifecycle + 1 MapView UI + 2 duplicate query + 2 repository + 4 submission boundary + 1 Add CR page interaction test); tighten existing release-bypass assertions.
- [ ] Consolidated manual acceptance: verify default GPS-only submission, tap/map-center picking, confirm/cancel/use-GPS, coordinate and distance display, accurate and stale/denied/poor GPS, outside-150 m rejection and development-only bypass, GPS refresh after pin confirmation, check/retry duplicates at the selected pin, acknowledgement reset on name/location changes, successful saved coordinates, existing form/points/demo notice, no tile/graphics fallback, 44px touch targets, portrait and landscape scrolling, Explore clustering regression, and Android/WebView behavior.

Files: src/views/AddPlacePage.vue, src/views/AddPlacePage.test.ts, src/components/MapView.vue, src/components/MapView.test.ts, src/composables/useMap.ts, src/composables/useMap.test.ts, src/composables/useContributionPin.ts, src/composables/useContributionPin.test.ts, src/composables/queries.ts, src/composables/queries.test.ts, src/composables/useDebounced.ts, src/services/contributionPin.ts, src/services/contributionPin.test.ts, src/services/errors.ts, src/repositories/mock/MockPlaceRepository.ts, src/repositories/mock/repositories.test.ts, src/config/environment.test.ts, README.md. No additional packages, map providers, native permissions or GPS polling. Real restroom data and server-side enforcement still belong to Phase D.

### A5.6. External walking directions (implemented; manual acceptance deferred)

- [x] Shared navigation service constructs a validated and encoded HTTPS Google Maps directions URL (api=1, destination latitude/longitude, travelmode=walking). Omit origin, name, account data and API key; Maps determines or asks for the start location. Link-based directions do not use a paid routing API ([Google Maps URLs](https://developers.google.com/maps/documentation/urls/get-started)).
- [x] Shared WalkingDirectionsButton on detail and Emergency screens preserves the Take me there action with an explicit external walking-directions label. Web/PWA use a regular new-tab link (noopener/noreferrer); native uses Capacitor App Launcher 6.0.4 and lets the OS resolve the HTTPS link to Google Maps or a browser. Reject invalid coordinates, prevent duplicate native launches, and offer retry/selectable URL on launcher failure. C5 must verify native handoff, missing Maps/browser availability and Android Back.
- [x] Details can open a valid destination without Taevago GPS; Emergency rechecks location freshness/accuracy and search status synchronously before opening, and refreshes if the fix is no longer valid. The next option uses its own coordinates.
- [x] Remove misleading straight-line-derived walking-minute estimates from Explore cards, Details and Emergency. Label distance as straight-line; Google Maps provides the actual walking route and travel time when available. Emergency ranking is unchanged (reliability work remains A6).
- [x] Label mock/sample destinations as demonstration only; preserve the demo warning. Directions need connectivity/coverage and do not verify that a restroom exists or is open.
- [x] Install @capacitor/app-launcher 6.0.4, compatible with the existing Capacitor 6 core. Only the relevant package/lockfile entries added. Typecheck, production build and 127/127 automated tests (104 previous + 12 navigation service + 8 button + 3 screen integration tests).
- [ ] Consolidated manual acceptance: verify detail and emergency links on phone web, installed PWA and Android with/without Google Maps installed, correct coordinate and walking mode, browser fallback, Android Back/return, retry and copyable link on native failure, stale Emergency fix, next candidate, GPS denied on Details, invalid coordinate disabled state, sample warnings and narrow portrait/landscape. Native sync and on-device tests remain C3/C5/C7.

Files: src/services/navigation.ts, src/services/navigation.test.ts, src/components/WalkingDirectionsButton.vue, src/components/WalkingDirectionsButton.test.ts, src/views/PlaceDetailPage.vue, src/views/EmergencyPage.vue, src/views/WalkingDirections.test.ts, src/components/PlaceCard.vue, src/services/geo.ts, src/services/services.test.ts, src/services/contributionPin.ts, src/composables/queries.ts, src/composables/useContributionPin.ts, src/constants/rules.ts, package.json, package-lock.json, README.md. In-app walking routing/ETA and any paid routing APIs remain deferred.

### A5.7. Map failure and fallback (implemented; manual acceptance deferred)

- [x] Show a slow-loading message after 5 seconds (or an initial renderer error), retain the 20-second initial-load deadline, and provide a List/Cancel action throughout loading. If the browser reports offline, skip startup or cancel loading immediately. Listen for online/offline events only while the map is mounted; ignore old generation callbacks and clear both timers on load/retry/unmount.
- [x] Keep a loaded Explore map, available local markers and selected place usable on partial tile errors or loss of connectivity; label street details as possibly missing. Show Retry and List beside the warning. Disable Retry while reported offline, then allow explicit retry after reconnect; do not force a view switch or assume provider recovery from the browser's online flag. Retry reloads the renderer using the current GPS/radius/results/selection, not a new GPS request. Preserve existing graphics-error and overlay-failure fallback.
- [x] Keep Add CR draft and form state. Disable map tap, map-center selection and confirmation when street details report errors or connectivity is lost until a successful retry; keep Cancel and GPS-only fallback available. All earlier GPS/proximity and duplicate validation still apply.
- [x] Configure Vue Query to run local demo/mock reads and writes even when offline; future server-backed repositories keep normal online-only requests. Explore/List, Details and Emergency are independent of street tiles (valid GPS still required for nearby and emergency search); no screen rewrite or additional dependencies. Existing demo notices remain; none of the sample restrooms represents verified real availability. Offline cold-start/app caching is B4, live data and sync are Phase D, and external directions may require internet.
- [x] Typecheck, production build and 140/140 automated tests (127 previous + 7 map lifecycle/recovery/picker + 2 warning/fallback UI + 1 Add CR fallback + 3 offline repository/query-policy tests).
- [ ] Consolidated manual acceptance: throttle network and verify 5-second slow notice and 20-second retry state; block the map host while internet remains available; disable network before and during loading/after ready, confirm retry disabled while offline and enabled after reconnect; verify partial tiles, graphics failure, List and TAE NA! remain accessible with valid GPS and already-loaded demo; change radius/filters and select a restroom, retry/open List/return to Map without resetting valid selection or filters; test Add CR partial/offline error blocks pin confirmation without losing form or draft; test GPS-only fallback (still validate location); verify no stuck loading, duplicate renderer or late callbacks. Verify pan, pinch, cluster and individual markers, recenter, radius/selection, rotation, narrow/landscape touch targets, Philippine coverage, attribution, demo labels and Android WebView performance. Physical-device/browser and native verification remain deferred to consolidated A7/C acceptance.

Files: src/config/map.ts, src/config/queryDefaults.ts, src/main.ts, src/composables/useMap.ts, src/components/MapView.vue, src/views/AddPlacePage.vue, src/composables/useMap.test.ts, src/components/MapView.test.ts, src/views/AddPlacePage.test.ts, src/composables/queries.test.ts, README.md. Existing ExplorePage.vue and EmergencyPage.vue remain independent of the renderer; the shared query configuration enables their local searches offline. No new packages or paid map service.

### A6. Emergency reliability (implemented; manual acceptance deferred)
- [x] Preserve A5.6 external Google Maps walking directions. Handle zero, very small, invalid and antipodal straight-line distances correctly while preserving unwrapped map-radius longitude calculations. Do not fabricate walking time.
- [x] Interpret reported schedules in Philippine time (Asia/Manila), not the device timezone. Support legacy daily ranges, overnight ranges including previous weekday/week boundary, explicit 24-hour opening, optional weekday-specific ranges with explicit closed days, and unknown/malformed hours. Unknown, scheduled open, closing within 30 minutes, scheduled closed, reported closed and unavailable are distinct states. Missing hours and ambiguous equal opening/closing times are unknown. A closed/hidden place status overrides its schedule.
- [x] Preserve existing local data without migration/reset: legacy null hours now mean unknown; only the explicit sample p7 in new/reset seed data uses a 24-hour declaration. New submissions start with unknown hours and confirmation date; creation timestamps are not evidence of confirmation. Legacy synthetic creation-as-confirmation values are treated conservatively. Display shared availability labels on Explore cards, Details and Emergency; show that reported hours do not guarantee access.
- [x] Open now (scheduled) excludes unknown and closed places and re-evaluates at Philippine minute boundaries using the existing clock; no new GPS polling. Emergency searches the wider 3 km radius independently of Explore filters and map tiles, includes unknown/closed-schedule candidates in the query, then computes current eligibility. Rank up to five unique candidates: scheduled open first, closing within 30 minutes second, unknown hours last as clearly labeled alternatives. Exclude scheduled/reported closed, hidden, invalid or out-of-radius locations. Keep access penalties (free 0, paid 50, key 100, customers-only 150), pending +100 and sufficiently low-rated +150; add +150 for missing or at least 30-day-old confirmations. These are internal ranking units, not walking distance or time. Break ties by actual distance and ID.
- [x] Bind emergency results to their exact GPS origin, preserve a chosen eligible candidate during schedule updates, drop ineligible candidates, and recheck actual clock, fresh/accurate GPS, result origin and candidate coordinates immediately before directions. Refresh/next/Details/Explore options remain available; no claim of a guaranteed open restroom. Retain all demo warnings and offline local data behavior.
- [x] Resolve the user-reported Vite missing App Launcher import: confirm package.json and package-lock.json already specify 6.0.4, clean npm ci installs it, Vite development transform resolves the import, and production build succeeds. Add recovery instructions to README; no dependency changes.
- [x] Typecheck, production build and 164/164 automated tests (140 previous + 15 net service tests + 2 repository + 1 minute-refresh query + 6 emergency/detail interaction tests).
- [ ] Consolidated manual acceptance: verify Philippine-time schedule even with a different device timezone, daily/overnight/weekday/24-hour boundaries, unknown hours on new and older saved records, closing-soon warning, closed/hidden exclusion, scheduled-open filter and updates at time boundaries. Verify ranking by distance, access, pending/low ratings and freshness, unknown fallback, next/refresh/no results, GPS denied/coarse/stale or changed while opening directions, status changes while on screen, confirmation/date and demo labels, details/rating/report/Add CR regressions, offline search, external navigation on web/PWA/Android, and portrait/landscape layout. Verify clean npm ci after pulling dependency changes.
- Limits: schedule supports one interval per day, not holidays, split shifts or live closures. Entering, verifying and correcting real schedules and moderating closure reports remain D4/D5 (do not assume a report has automatically changed a place's status).

Files: src/types/index.ts, src/constants/rules.ts, src/services/geo.ts, src/services/time.ts, src/services/placeView.ts, src/services/emergency.ts, src/stores/location.ts, src/composables/queries.ts, src/repositories/mock/MockPlaceRepository.ts, src/repositories/mock/seed.ts, src/components/PlaceCard.vue, src/components/FilterSheet.vue, src/views/EmergencyPage.vue, src/views/PlaceDetailPage.vue, src/views/AddPlacePage.vue, src/services/services.test.ts, src/repositories/mock/repositories.test.ts, src/composables/queries.test.ts, src/views/WalkingDirections.test.ts, README.md. No new dependencies or paid routing.

### A7. Phone testing (2–4 hours; deferred to consolidated acceptance)

```bash
npm run dev -- --host 0.0.0.0
```

Open the displayed network address on a phone on the same Wi-Fi. Use HTTPS hosting for real browser geolocation; HTTPS encrypts website traffic.

- [ ] Test 320, 360, 390 and 430px widths and landscape.
- [ ] Test Explore/list scrolling and emergency button.
- [ ] Test filters, ratings, reports and form keyboard.
- [ ] Test granted/denied permissions, GPS disabled, slow internet and errors.
- [ ] Test external Maps navigation.
- Document results in README.md and fix affected screen files.

## 5. Phase B — PWA

A Progressive Web App is a website that can be installed and launched like an application.

### B1. Add PWA package
- [x] Pin vite-plugin-pwa 2.0.0 (supports Vite 5 and Node 20.19+; continue using Node 22+ for MapLibre). Existing Vite 5 and Capacitor 6 versions are unchanged.
- [x] Install from the updated lockfile after pulling: `npm ci`.
- [x] Generate installation metadata only for builds; development and automated unit tests do not activate the PWA plugin. B4 handles explicit browser-only worker registration.
- [ ] Before public release, review and remediate dependency audit findings with compatible upgrades, including existing Vite/Capacitor CLI/test dependencies and the PWA build-time Workbox/glob chain. Baseline audit reported 19 affected packages (8 moderate, 7 high, 4 critical); after B1 there are 21 (10 moderate, 7 high, 4 critical). The two added findings are vite-plugin-pwa and workbox-build inheriting the glob advisory in build tooling. Audit counts are point-in-time and include dependency-chain findings. Do not run `npm audit fix --force` blindly.
- Files: package.json, package-lock.json, vite.config.ts.
- A plugin adds capabilities to existing software.

### B2. Manifest
- [x] Configure manifest in vite.config.ts and metadata in index.html. Generate dist/manifest.webmanifest and its HTML link with the build plugin; no separate hand-maintained manifest.
- [x] Set a stable app identity (`id: '/'`), English language and the approved metadata below. Add theme color, description, Apple home-screen title and touch icon to the existing HTML without changing the viewport or favicon.
- [x] Keep `injectRegister: null`: no injected auto-registration script. B4 adds explicit secure-web-only registration in application code, and B5 adds user-controlled updates.

A manifest tells the browser the app name, icons, colors and launch behavior.

| Setting | Implemented value |
|---|---|
| Name / short name | Taevago |
| Description | Find nearby comfort rooms when you need them. |
| Theme | #0f9d8a |
| Background | #f6f7f9 |
| Display | standalone |
| Start URL | /tabs/explore |
| Scope | / |
| Orientation | any |

Standalone hides the usual browser address bar.

### B3. Icons (artwork and assets implemented before A5.2)
- [x] User selected original Taevago Option A: white location pin with teal toilet silhouette. Finalized at the existing primary brand color #0f9d8a.
- [x] Create reusable public/icons/icon-1024.png master, public/icons/icon-192.png, public/icons/icon-512.png, public/icons/maskable-512.png and public/favicon.ico (16, 32 and 48 px).
- [x] Reference favicon in index.html using the Vite base URL to replace the default browser globe.
- [x] Verify asset dimensions, opaque maskable background, safe-area clearance, typecheck, automated tests, production build and preview HTTP availability.
- [ ] Visually verify browser favicon and launcher appearances during final consolidated acceptance.
- [x] Reference the approved 192×192 and 512×512 regular PNGs (`purpose: any`) and separate 512×512 maskable PNG (`purpose: maskable`) in the generated manifest. Add the existing 192×192 Apple touch icon; no artwork changes.
- Reuse the approved artwork for Android C6 when the native project exists.

A maskable icon adapts to different launcher shapes; the symbol is padded to remain inside the central 80% diameter safe circle. PWA manifest references are implemented; Android-specific launcher resources remain C6.

B1–B3 verification:
- [x] TypeScript check, all 164 existing automated tests and production build pass.
- [x] `npm run verify:pwa` checks the emitted manifest fields, launch route, all three icon dimensions and exact approved artwork, favicon/HTML links, and absence of an injected registration script (B4 extends this to generated worker policy).
- [ ] Consolidated manual acceptance: inspect the manifest and icon previews on the hosted HTTPS build, verify the correct tab and installed icon (including maskable crops), app name/colors, launch route, standalone mode, no desktop frame, portrait/landscape and prior A1–A6 behavior. Confirm no unwanted reload or development worker. Complete installation, offline and updates after B4–B6 in B7; confirm native launcher branding in C6/C7.

### B4. Offline support
- [x] **B4.1 — Worker generation.** Precache all built JS/CSS including lazy-loaded routes and the bundled map renderer/worker, HTML, manifest, favicon and approved install icons. Exclude unused 1024px master artwork. Restrict navigation fallback to root, known tab routes, place Details and Emergency; no runtime caching of remote tiles, API data, GPS or contributions.
- [x] **B4.2 — Secure web registration.** Explicitly register the built worker through src/services/pwa.ts (originally main.ts; now App.vue/usePWA in B5), only in secure production browser/PWA contexts. Native and dev skip registration; unsupported/blocked workers do not prevent online use. An installed newer worker waits instead of forcing a reload; user-controlled updates are implemented in B5.
- [x] **B4.3 — Connection state.** src/composables/useNetwork.ts reads the browser's current online hint, responds to online/offline, pageshow and visible resume, and removes listeners on unmount. A network connection does not prove a remote provider is available.
- [x] **B4.4 — Offline notice and fallback.** src/components/OfflineBanner.vue appears on Explore, Details, Emergency, Add CR and Profile while offline. Explore initially chooses List on an offline launch, but never forces a later view switch. Existing map error/retry/list controls and GPS validation remain intact.
- [x] **B4.5 — Local data.** Reuse the existing persistent mock/demo database and Vue Query offline policy from A5.7, rather than invent another cache or storage service. Nearby, Details, Emergency, filters, reviews, Profile and duplicate checks use local data; GPS-dependent features still require a valid fix. Demo contributions remain on this device; saving is best-effort if browser storage is available. Future backend queries, shared submissions and real synchronization remain Phase D.
- [x] **B4.6 — Freshness warning.** Emergency explicitly labels offline candidates as local sample data/reported hours rather than live availability, advises checking access, and warns that external directions may not load. Preserve prior ranking, reported-hours checks, next-candidate and just-before-navigation GPS guard. No verification of real restroom existence or availability.
- [x] **B4.7 — Automated verification.** TypeScript, 175/175 unit tests and production build pass. Extend `npm run verify:pwa` to inspect the generated worker's precache inventory, navigation allowlist, cache policy and waiting behavior, and preserve B1–B3 manifest/icon checks. Unit tests cover web-only registration, blocked/unsupported workers, network transitions and resume, listener cleanup, local offline reads/real mock write persistence and Emergency warning plus GPS guard. Built-worker inspection is not a real browser service-worker lifecycle test.
- [ ] **Consolidated manual acceptance (B7/A7/C7):** On HTTPS/localhost, load once online and wait until the worker controls the page and precache completes; disconnect, close and relaunch/reload root, Explore, Add CR, Profile, Details and Emergency directly. Check local data with valid GPS, denied/unavailable GPS handling, list and filters, offline/reconnect notice (including resume), map missing-tile warning/list fallback and explicit retry, locally saved demo contributions after reload, emergency freshness warning/next candidate and stale GPS guard, external directions warning, no fake live availability. Confirm not-yet-cached first-ever offline visit cannot launch, API/tile responses are not cached, no worker in a fresh development or Capacitor instance, no automatic update/reload, narrow portrait/landscape headers and prior A1–A6/B1–B3 regressions. Test final update UX after B5 and hosted direct links after B6.

A service worker is a background browser program that can cache application files. A cache stores previously downloaded information for reuse.

Offline scope: the web interface after a successful online visit/install and local labeled sample data. GPS may work offline, but is not guaranteed. Street tiles, live routes and shared data need connectivity; browser storage and caches can be cleared or evicted. No full offline map, real backend cache, real-data validation, or offline-to-server sync is included. Use `npm run build`, `npm run verify:pwa`, then `npm run preview` on localhost (not the Vite dev server) for production-browser testing.

Files: vite.config.ts, src/main.ts, src/services/pwa.ts, src/composables/useNetwork.ts, src/components/OfflineBanner.vue, src/composables/queries.ts, src/views/{ExplorePage,EmergencyPage,PlaceDetailPage,AddPlacePage,ProfilePage}.vue, scripts/verify-pwa.mjs, related tests and README.md. No package or lockfile changes.

### B5. Updates
- [x] **B5.1 — Detect updates.** Observe the production web worker registration, pre-existing waiting worker, new installs and controller changes. First install is not an update. Check for updates on visible resume/reconnect and every 30 minutes while visible/online, with a one-minute cooldown; failed checks do not block the app.
- [x] **B5.2 — Shared lifecycle.** src/composables/usePWA.ts owns the single registration and lifecycle from App.vue, reusing the existing secure-web guard in src/services/pwa.ts. Remove duplicate registration from main.ts. Keep dev/native/insecure/unsupported contexts excluded; clean up event listeners and timers.
- [x] **B5.3 — Update prompt.** src/components/AppUpdatePrompt.vue provides an accessible, responsive non-modal notice with explicit Later and Update now actions. Do not cover emergency use or interrupt contribution work. Later dismisses this waiting version for the current app session; a new waiting worker or later launch can prompt again.
- [x] **B5.4 — User-controlled activation.** Keep Workbox `skipWaiting: false` and `clientsClaim: true`. Send `SKIP_WAITING` only when a user accepts a waiting update; reload once only when the accepted worker controls the page and the reload guard still allows it. Handle duplicate clicks, rejected messages, failed workers and a 20-second activation timeout without forced refresh. If another tab activates a version, offer a user-controlled refresh rather than reloading this tab automatically.
- [x] **B5.5 — Protect contributions.** src/composables/useUpdateGuard.ts manages scoped locks for dirty Add CR fields, edited/confirmed map pins, duplicate acknowledgement, open rating/report dialogs and their pending submissions. Retained Ionic drafts remain locked across tab switches. App.vue also blocks the prompt/actions on Add CR and Emergency and during any TanStack Query mutation. Recheck the guard before both activation and reload. If a contribution starts during activation, finish or clear it before explicitly refreshing; never reload automatically when the lock clears. User-initiated browser reload/close is outside this guard.
- [x] **B5.6 — Automated verification.** TypeScript, 192/192 tests, production build and `npm run verify:pwa` pass. Tests cover initial install, waiting/new update, Later, accepted activation, duplicate clicks, blocked and mid-activation edits, other-tab activation, failure/timeout, resume/recheck and listener cleanup; actual editor locks and prompt buttons are also tested. The build script now distinguishes stale/missing clientsClaim and cache-cleanup flags and suggests rebuilding before verification.
- [ ] **Consolidated B7 acceptance:** Serve two distinguishable consecutive production builds at the same HTTPS/localhost origin (initial B5 rollout from B4 has no old-client prompt until B5 loads). Install version A and wait for control; deploy B and allow update check. Verify first-install silence, waiting prompt, Later/no refresh, navigation, close/relaunch, repeated update detection, Update now/one reload and version B. Test dirty Add CR (including hidden cached draft and pin), rating/report dialogs, pending writes, Emergency and work begun during activation; prompt returns only after locks clear and no unapproved reload. Test activation/check failures, offline/reconnect/resume, stale-worker timeout, other-tab activation/no auto reload, both orientations, keyboard/focus, 44px buttons, protected demo persistence and all earlier B4 offline behavior. Verify native/dev never register or display a prompt. Include update instructions and actual screenshots in Phase E.

A composable is a reusable Vue function that shares behavior. A waiting service worker is a downloaded update that has not yet taken control of the app. No additional packages are needed. Updates are coordinated within each open app instance; a version activated in another tab can change its worker/cache before this tab refreshes, so old lazy-loaded chunks may be unavailable until the user safely reloads. No cross-tab draft syncing or server data migration is implemented.

### B5A. Accounts and mandatory authentication (approved 2026-12-22)

Decision: complete B5A before B6. Guests may access only Welcome, Login, Register, email verification/callback, password recovery/reset, Terms and Privacy. All core routes (Explore map/list, filters, Details, Emergency, directions, Add CR, reviews, confirmations, reports, points and Profile) require an authenticated account. No guest skip in deployed builds. Keep development-only test fixtures isolated; never ship an authentication bypass.

- [x] B5A.1 — Create a dedicated Supabase project on the Free plan, preferably a nearby Southeast Asia region if available. Enable email/password; configure localhost development URLs and decide email delivery/verification settings. Record public project URL and publishable key in ignored local configuration, never database password, secret/service-role key or OAuth client secret in frontend or Git. Project creation and dashboard configuration require owner access. User confirmed all seven setup checks passed on 2026-12-22.
- [x] B5A.2 — Install compatible pinned Supabase JS SDK, configure public environment variables, shared client and validation. Fail closed in release if configuration is missing; mock restroom source is separate from real auth.
  - Implementation: user committed SDK 2.120.1 and lockfile; shared lazy singleton client uses PKCE, persistent sessions and token refresh, with explicit callback handling deferred. Release builds validate the public configuration; client initialization validates it again. Added mocked client tests. npm registry DNS failure prevents clean install and full automated execution in implementation environment. User confirmed all five local verification checks passed; B5A.2 accepted. Existing demo is not yet authenticated; do not deploy until B5A is complete.
- [x] B5A.3 — Versioned profiles migration keyed to auth.users, minimal display name, timestamps, least-privilege RLS, no client-writable points/trust. Test isolation between two accounts.
  - Migration and rollback-only SQL security checks committed under supabase/. User confirmed migration, RLS checks and frontend verification passed (10/10). Real Auth API signup/isolation verification remains B5A.16. No application runtime changes in this step.
- [x] B5A.4 — Auth service and Pinia store, initialization/loading/error states, auth event cleanup and test doubles.
  - Implemented service and store with typed registration, session restoration, synchronous SDK events, serialized actions, safe UI errors, retry and disposal. Added mocked unit tests. No root initialization or routes wired yet; local session is UI state only. Callback, verification, recovery completion, expiry and account cache isolation remain subsequent steps. User confirmed all six verification checks passed.
- [x] B5A.5 — Branded Welcome screen with Create account and Log in; no guest access; accessible mobile/landscape UI.
  - Implemented `/welcome` with approved icon, scrollable safe-area layout, accessible links and temporary `/register` and `/login` destinations (no guest link). Existing demo entry remains unchanged until B5A.10; mandatory access is not yet enforced. Suppress GPS startup/resume and update prompt on staged routes; allow only these new app-shell paths in worker. Legal links deferred until actual policy content. Added component navigation and route classification tests; user confirmed 5/5 verification checks passed. Visual acceptance remains consolidated.
- [x] B5A.6 — Registration with email, display name, password and confirmation; clear terms/privacy acknowledgement, minimal fields, password manager support, validation and safe errors. No phone number or required photo.
  - Implemented actual signup form, field validation, password visibility/autofill, preview acknowledgement, safe neutral email instructions, offline guard, duplicate submission prevention, password cleanup and component/validation tests. No real Terms or Privacy consent yet; public signup blocked by release policy until legal content and consent are implemented. Email confirmation callback B5A.8, Google B5A.14, mandatory routes B5A.10. User confirmed 5/5 verification checks passed; actual email delivery and visual acceptance deferred.
- [x] B5A.7 — Login with email/password, show/hide password, autofill, pending/error states and Google option when configured.
  - Implemented real login form, local session restoration/retry, password visibility and autofill, validation, duplicate-submit protection, offline guard, safe errors, password cleanup, existing-session continue/signout and fixed internal navigation only with confirmed email, non-expired session and no recovery pending. Store falls back to SDK login result only when no newer event occurred. Added component and validation tests; user confirmed 5/5 verification checks passed. Google option B5A.14, password recovery B5A.9, global route enforcement B5A.10; preview only.
- [x] B5A.8 — Email verification, resend cooldown, confirmation/callback route, expired link recovery; do not unlock unverified accounts. Verify actual delivery and production redirect in B6; configure appropriate SMTP and rate limits before public signup.
  - Implemented explicit PKCE confirmation callback, URL query/hash removal, neutral resend flow with 60-second store cooldown, expired/invalid link guidance, registration/login links and PWA route allowlist. Require login after successful confirmation; do not continue with recovery or unverified session. Default ConfirmationURL template and same-browser origin required. Resend may lack a usable verifier; verified password login remains fallback. Added parser/cooldown tests. User reported TS2339 (never) in the confirmation store; corrected by reading a fresh typed session snapshot after the asynchronous exchange and added five regression cases for SDK result, auth events, signout, account mismatch and recovery. User confirmed local automated verification passed after fix; real provider smoke tests pending. Recovery and OAuth callbacks remain B5A.9/14; global route protection B5A.10.
- [x] B5A.9 — Forgot/reset password with non-enumerating responses, recovery callback, new password validation and expired-link recovery.
  - Implemented dedicated request/reset pages, SDK reset and update calls, explicit PKCE exchange, neutral email response, 60-second cooldown, non-secret persistent recovery lock, memory-only 10-minute update grant, password validation, signout after update, URL cleanup and PWA paths. Reload requires fresh recovery after signout. This is staged UI state, not global authorization; B5A.10 must enforce recovery locks on all core routes. Added unit/store tests; local verification passed (5/5); live email recovery pending. Default recovery template and same browser/origin required.
- [x] B5A.10 — Mandatory route guards, await auth initialization before rendering protected UI, sanitize internal return routes, guard deep links and repository actions; defer GPS until authenticated and needed. Update PWA navigation allowlist for public auth/legal routes without caching auth/API responses.
  - Implemented root startup guard, direct-link protection, verified/expiry/recovery eligibility, safe return path, startup loading, runtime repository wrapper, protected outlet teardown, query/GPS cleanup and authenticated location startup. Existing auth paths already in PWA allowlist; legal routes deferred pending real content. Added route/access/repository tests. User confirmed all five verification checks passed. Existing mock DB remains shared and in-flight mock writes cannot be cancelled; persistent isolation and identity binding are B5A.12, server enforcement Phase D. No public deployment before remaining B5A tasks.
- [x] B5A.11 — Persistent sessions, refresh/expiry handling, auth event handling and safe account switching. Review web storage/XSS exposure; native secure storage and callback integration in C5. No repeated login for valid sessions.
  - Retained SDK persistence/auto-refresh, added deduplicated getSession reconciliation on foreground/resume/reconnect and near expiry, throttled ordinary checks, revision protection against stale results, reactive expiry and cross-tab recovery lock checks, retry on Login, and root PWA start_url. Cache/GPS cleanup runs before outlet update. Documented web storage/XSS risks and native C5 boundary. Added six store regression tests. Owner reported 310/311 tests passed; password recovery marker cleanup regressed when removed from ordinary session restoration. Restored explicit cleanup after successful recovery logout and ordinary logout, with three additional regression tests for success, failure and initialization. User confirmed 314 tests and 5/5 checks passed; real browser multi-tab/PWA tests pending. Persistent demo isolation remains B5A.12 and offline policy B5A.15.
- [x] B5A.12 — Profile reads the signed-in account; isolate demo local contributions by user ID and clear account-specific in-memory query caches, drafts and location state on logout/account switch. Never attribute old anonymous demo records to a real user automatically. Mock restroom data remains labeled; no shared production points yet.
  - Implemented RLS profile read, verified account display, zero-start per-account local demo DB, owner-bound repository operations, legacy keys untouched, cache/GPS/filter cleanup and four isolation tests. Same-origin local storage remains inspectable and same-account multi-tab concurrent writes are not synchronized; no production data. Owner confirmed automated and single-account live checks passed; live two-account verification pending.
- [x] B5A.13 — Logout and account deletion with confirmation, authenticated server-side deletion (no privileged key on client), reauthentication as appropriate and documented data retention/cleanup; revisit contribution retention in D5.
  - Implemented Profile logout and password-confirmed deletion, server Edge Function with bearer identity and password reauthentication, global refresh revocation then hard delete/profile cascade, current-origin local demo cleanup and stale-session tombstone. Added three store tests and deployment instructions. Owner confirmed function deployment and 24/24 acceptance, including disposable account deletion and original account preservation. OAuth-only reauth B5A.14; JWT expiry, provider backups/logs and other devices are residual limitations. No production deployment.
- [x] B5A.14 — Google OAuth via Supabase, configure Google credentials in provider dashboard only, allowlisted callback URLs, cancellation/error handling; test hosted redirects in B6 and system browser/PKCE native callback in C5.
  - Implemented Google buttons with preview acknowledgement, separate explicit PKCE callback, same-tab attempt marker with safe return path, cancellation/error handling, PWA allowlist and eight regression tests. Google-only deletion uses verified-email password reset to set a Taevago password then existing password-confirmed deletion; live verification required. Google provider configuration accepted (17/17); owner confirmed localhost Google login, same-tab redirect to Explore, Google Profile information and refresh persistence (6/6 with service worker bypass). Owner subsequently confirmed normal service-worker-controlled login succeeded with bypass disabled. Cancellation/error, account linking, two-account isolation and Google-only password setup/deletion remain deferred to B5A.16/consolidated acceptance; hosted/native callbacks remain B6/C5; public legal consent remains blocked.
- [x] B5A.15 — Offline session handling: previously authenticated users may use permitted local demo functionality with a still-valid session; no first-time offline signup/login, expired-session bypass, live-data promise or offline server writes. Revalidate on reconnect; fail closed when session cannot be established.
  - Implemented central online-only account-operation guard, deduplicated reconnect (SDK refresh for an existing session, retry failed initialization, no second token store), offline login/register notices and disabled submit/Google actions, online-only settings/profile requests, clearer local demo/session expiry notices and local logout with explicit unconfirmed server revocation feedback. Existing expiry/recovery/deletion and repository identity gates remain authoritative for local UI; server authorization stays with Supabase/RLS. SDK restoration may require a refresh even just before expiry, so access fails closed if no eligible session is returned. No offline live API caching, queued server mutations or token duplication. 345/345 automated tests, typecheck, production build and PWA verification passed using placeholder public build configuration. Real local account and browser/device checks deferred.
- [x] B5A.16 — Automated security and regression verification: initialization, protected routes, login/register/verification/recovery, session expiry, OAuth errors, user isolation, logout/deletion, no secret leakage, no auth response caching, update guard for auth forms/callbacks and prior A/B features. Run typecheck, tests, build and verify:pwa.
  - Automated verification completed 2026-12-23: 391/391 tests across 40 files (46 added), TypeScript, production build with synthetic public Supabase configuration, PWA verification and diff check passed. Added early HTML no-referrer policy, stricter callback token rejection and OAuth authorization URL validation, malformed-session guard, account-switch protections around confirmation/recovery signout, explicit tested update eligibility including session checks, mocked profile ownership and deletion contract tests, and built-file checks for static-only caching, excluded auth/REST/function API fallback and recognizable private credential literals. The scan is bounded/pattern-based, not proof of absence of all secrets; the frontend gate is not server authorization. No database migration, provider change, deployed function change or live user/account mutation. Previous owner-reported SQL RLS verification retained; new real Auth API signup/two-account isolation, OAuth cancellation/linking/Google-only password setup/deletion, offline browser and hosted/native callback verification remain pending for consolidated acceptance and B6/C5. B5A.17 next.
- [x] B5A.17 — Update README, environment template and acceptance checklist; document dashboard setup, redirect configuration, email limits and account lifecycle. Include real authentication screenshots in E. Manual acceptance remains consolidated except required owner/provider setup and integration smoke checks.
  - Documentation completed 2026-12-23: [authentication setup and acceptance](AUTHENTICATION_SETUP_AND_ACCEPTANCE.md), README and public environment template updated. Prior local smoke results retained, outstanding real API, OAuth edge cases, offline, hosted/native and final visual checks remain unchecked. TypeScript, 391/391 automated tests (40 files), production build with synthetic public configuration and PWA verification passed; promotional assets excluded from dist. B6 next (authenticated labeled demo; no public launch).

Cost target remains PHP 0/month within free-tier terms and quotas, not guaranteed; check SMTP delivery, OAuth consent and hosting restrictions before release. Keep real accounts separate from local mock restroom data. B5A does not implement shared restroom records, real points, production moderation or server-side contribution rules.

#### B5A consolidated acceptance

Use the [detailed setup and acceptance guide](AUTHENTICATION_SETUP_AND_ACCEPTANCE.md) together with the offline/security checklists below.
- [ ] New email account, verification/resend, valid/invalid login, recovery/reset, Google success/cancel, duplicate signup and expired links; no GPS prompt before authentication.
- [ ] Guest direct protected URLs and installed launch redirect to auth, successful login restores safe destination, valid session survives refresh/relaunch, logout/expiry locks all core routes, account switching never exposes prior user's data or drafts.
- [ ] Two real test accounts verify profile RLS, account deletion, no privileged keys in built files, no cached auth responses, offline valid/expired session behavior and safe update prompt during authentication.
- [ ] Mobile portrait/landscape, keyboard, accessibility, HTTPS email/OAuth callbacks (B6), native callback/secure storage (C5/C7); capture actual screenshots in E.

### B6. Deploy to Vercel
- [x] B6.1 — Add Vercel Vite build configuration, actual-route-only SPA rewrites (including all authentication callbacks), basic demo security/cache headers, local source-upload exclusions and route configuration regression tests. Document setup in README, environment template and [Vercel deployment guide](VERCEL_DEPLOYMENT.md). TypeScript, automated suite (including four new hosting tests), production build with synthetic public configuration and PWA verification passed locally. Tests validate configuration, not Vercel CDN behavior. No application logic or dependency changes.
- [ ] B6.2 — Owner links a dedicated Vercel demo project from the feature branch, selects Node 22.x and sets public Supabase configuration in Production/Preview. Keep main unchanged; no automatic default-branch deployment.
- [ ] B6.3 — Deploy authenticated labeled demo; verify deployment protection and avoid assigning public production domain until intended. Record exact HTTPS URL.
- [ ] B6.4 — Configure Supabase hosted email confirmation, recovery and Google return URLs.
- [ ] B6.5 — Configure exact hosted Google OAuth JavaScript origin, retain Supabase callback, keep Testing audience.
- [ ] B6.6 — Hosted smoke verification, direct links, email/OAuth callbacks, headers, mobile GPS and labeled demo. Full manual acceptance remains deferred; no public product release before Phase D/legal/acceptance.
  - [x] B6.6.1 — Hosted MapLibre worker compatibility fix: owner confirmed map loads on desktop and iPhone after [aeedfcb](https://github.com/arabernardo/taevago-app/commit/aeedfcb0632e58378a85944a5ab15ab0e7610cf2). Dedicated bundled worker, ES2021 target and ES worker format retained. No map provider change.
  - [x] B6.6.2 — Fix the portrait map when no sample CRs match: keep the map in the expanding layout, show compact empty-result actions below it, retain list empty state and short-landscape scrolling.
  - [x] B6.6.3 — Prefetch the authenticated profile name without delaying Explore; share the account-keyed in-memory query, retain the last known name during refetch, use a neutral loading/unavailable message instead of the fake Tae Hero name, and prevent stale reads from overwriting a Settings rename. Existing account-access cache cleanup and server ownership checks retained.
  - [x] B6.6.2–B6.6.3 automated checks: TypeScript, 403 tests (8 new component regressions), demo production build with synthetic public configuration, PWA artifact checks (including bundled map worker in precache).
  - [x] Owner smoke acceptance (2026-12-23): iPhone portrait map with no results now fills the available space (screenshot reviewed); owner confirmed display name is now correct. This is not full acceptance of landscape, offline, or two-account behavior.
  - [ ] Consolidated hosted/device acceptance: redeploy latest branch; confirm empty-result portrait map fills available space with compact actions and visible emergency/tab controls, results and selection remain functional, list fallback and short-landscape scrolling work; Profile uses correct name on first visit/revisit and after Settings rename, neutral status on cold/failed load, cached name offline, no previous account name after switching; confirm no regression in mobile map, login or PWA update flow. Physical iPhone/Android and live two-account tests remain pending.

Hosting places the app on an internet-accessible server. SPA routing lets the client handle page navigation; direct links need a hosting fallback to index.html. Vercel production-target build terminology is not the same as production-ready Taevago data. A noindex header is not access control. Owner reported the dedicated demo at https://taevago-demo.vercel.app/ is accessible and showed the map loading in desktop and iPhone screenshots. Full hosted settings, deployment protection, and callback verification are not yet recorded as accepted.

### B7. Test installation
- [x] B7.1 — Review existing PWA configuration and built-artifact verification. Latest B6.6 fixes passed 403 tests, TypeScript, production build and PWA verification; existing standalone manifest, approved icon assets and explicit web-only worker registration retained. No code changes necessary for installation.
- [x] B7.2 — Hosted public-entry smoke check: HTTPS welcome page opens at https://taevago-demo.vercel.app/ and links to the manifest and Apple touch icon. This does not verify the actual hosted manifest response or installed worker lifecycle.
- [x] B7.3 — Document installation instructions and acceptance expectations in [PWA installation guide](PWA_INSTALLATION.md), including iPhone, Android, desktop inspection, offline and session behavior, and safe updates.
- [ ] B7.4 — Consolidated device acceptance: correct icon, HTTPS manifest/service worker, install option, standalone home-screen launch without browser chrome or desktop phone frame, auth/session, GPS/map/list, offline shell and truthful freshness/fallback warnings, reconnect, update prompt and direct routes. Defer full manual acceptance until the end as requested by owner. Do not mark device installation passed until observed.
- [ ] B7.5 — Record device results and resolve installation-specific issues before final release. Phase C implementation may proceed while manual acceptance is deferred.

Estimated basic PWA effort: 1–2 days, excluding advanced caching. No Play Console account required.

## 6. Phase C — Android with Capacitor

### C1. Existing configuration
- [x] Reviewed capacitor.config.ts: appId ph.taevago.app, appName Taevago, webDir dist. Keep all three; no need to run cap init again. No remote server URL or cleartext override. The Android app bundles the compiled web application, rather than embedding the Vercel website.
- [x] Added regression checks for app identity, bundled output and matching dependencies.

An app ID uniquely identifies the Android application.

### C2. Version selection and dependencies
- [x] Replace the original Capacitor 6 proof-of-concept plan with Capacitor 8, matching the owner's existing Node 22 / Android API 36 development workflow. Capacitor 6 and 7 are past support; Capacitor 8 is in maintenance at the time of this change. Capacitor 9 requires Node 24 and a newer Android Studio; defer that migration until needed. Recheck supported versions and Google Play target requirements before publication.
- [x] Pin @capacitor/core, @capacitor/cli and @capacitor/android to 8.7.2, @capacitor/app-launcher to 8.0.2, and @capacitor/geolocation to 8.2.7. Native plugins use the same major version; individual plugin minor versions can differ. Regenerate the npm lockfile, preserve existing web dependencies and the owner's go:preview script.
- [x] npm ci, Capacitor CLI version and installed package alignment, TypeScript, 406 automated tests (3 new configuration checks), production build with synthetic public demo config and PWA verification passed in the development workspace. No deployment performed. Android SDK/Gradle/emulator build and device behavior are not tested yet.
- [ ] Owner local preparation for C3: Node 22+; Android Studio Otter 2025.2.1 or newer, Android SDK Platform 36, SDK tools/platform tools and JDK 21 (bundled in Android Studio). Android 7 / API 24 is the Capacitor 8 native minimum; current WebView capabilities and app behavior still need verification.
- Files: package.json, package-lock.json, src/config/capacitor.test.ts, src/services/location.ts (comment only); capacitor.config.ts reviewed but unchanged.

A major version is the first number of a version and often indicates compatibility changes. A lockfile records exact dependency versions for reproducible installations. Reference: [Capacitor support policy](https://capacitorjs.com/docs/main/reference/support-policy), [Capacitor 8 setup](https://capacitorjs.com/docs/v8/getting-started/environment-setup), [target SDK](https://capacitorjs.com/docs/v8/android/setting-target-sdk).

Pull the current feature branch and run npm ci before C3. Use npm run preview for local-only preview; go:preview also deploys to Vercel. Native OAuth, confirmation/recovery redirects and secure session storage remain C5 tasks; do not assume existing web OAuth works inside the Android WebView or publish a native build yet.

### C3. Generate Android
- [x] Generated the Capacitor 8 Android project with npx cap add android and synced the production demo bundle. The branch now tracks native Java/Gradle/resource files including the executable Gradle wrapper and its JAR. No need to repeat cap add android on a fresh checkout.
- [x] Verify app ID/namespace ph.taevago.app, name Taevago, versionName 0.0.1 (matches package.json), versionCode 1, Android min SDK 24 / compile and target SDK 36, AGP 8.13.0, Gradle 8.14.3 and Java 21; retain the native plugins for App Launcher and Geolocation. Correct the generated Android instrumented test's package assertion to ph.taevago.app.
- [x] Remove blanket android ignore from root .gitignore; use native ignore rules for generated web assets and plugin copies, local SDK/IDE files, Gradle outputs, signing keys/properties and APK/AAB files. Disable conventional Android app backup in the manifest as an initial account-data precaution; secure native session storage and backup/transfer behavior still require C5 review.
- [x] Add local-only npm scripts android:sync (build, verify PWA, sync) and android:open (open Android Studio). Generated native dependency paths are project-relative, not tied to the development workspace.
- [x] Automated source checks, TypeScript, 410 tests (4 new Android project checks), production demo build using synthetic public configuration, PWA artifact verification, and native sync completed; 66 copied web files matched the production build byte-for-byte. No generated web bundle, environment, SDK paths or credentials committed; no Vercel deployment.
- [x] Owner local Android Studio smoke build: initial :capacitor-geolocation:compileDebugKotlin / Tag mismatch issue reported, then owner confirmed it was resolved (2026-12-23) after troubleshooting. Exact root cause/recovery command not confirmed; no Gradle or dependency changes made.
- [ ] Full APK and emulator/device acceptance remains pending (Android SDK not installed in the automation workspace). Perform during the consolidated native acceptance. C4 foreground location permissions, C5 native auth/lifecycle, and C6 custom native icons/splash remain pending. The generated native artwork is placeholder-only.

After pulling the branch, install its pinned dependencies, ensure existing local demo Supabase public configuration is set, and use:

```bash
npm ci
npm run android:sync
npm run android:open
```

Android Studio should use its JDK 21 and have SDK Platform 36 installed. For each frontend change, rerun android:sync before testing the native app; it does not deploy to Vercel. Do not use go:preview as a local-only command because the owner added a Vercel deployment there. Do not run cap add android again or commit generated dist/web assets. For local Gradle smoke builds later, from android/ run ./gradlew assembleDebug on macOS/Linux or .\gradlew.bat assembleDebug in Windows PowerShell.

Sync copies built web files and updates native dependencies. Android Studio builds and tests Android apps. Gradle compiles and packages Android projects.

### C4. Location permissions
- [x] Declare foreground-only coarse and fine location in android/app/src/main/AndroidManifest.xml; GPS hardware optional so unsupported devices can still install. Do not request background location or a foreground location service.
```xml
<uses-permission android:name="android.permission.ACCESS_COARSE_LOCATION" />
<uses-permission android:name="android.permission.ACCESS_FINE_LOCATION" />
<uses-feature android:name="android.hardware.location.gps" android:required="false" />
```
- [x] Android uses a native permission check before GPS. Automatic startup, page entry and resume do not prompt; Explore offers Allow location access, Add CR and Emergency allow explicit refresh. The location alias requests both permissions together; respect approximate-only grants without repeatedly requesting fine access. User may switch to Precise in Android app settings. Browser/PWA geolocation behavior unchanged.
- [x] Distinguish Capacitor 8 native errors for denied/restricted permission, disabled location, timeout, Google Play services failure and missing manifest declarations. Keep GPS wait bounded at 15 seconds after permission is resolved (10-second plugin request). Do not time out while the user is answering the OS permission dialog. Ignore stale/cleared request results.
- [x] Preserve approximate coordinates for Explore with an uncertainty warning; explicit approximate-only permission cannot authorize Emergency recommendations or proximity-restricted contributions, even if reported accuracy appears adequate. Keep the existing 60-second freshness and 50 m (contribution) / 150 m (Emergency) accuracy limits, release mock restrictions and no polling.
- [x] TypeScript, 429 automated tests (19 new native permission/error cases plus manifest assertions), production demo build and PWA verification, Android sync passed. No new dependency or deployment.
- [ ] Consolidated device acceptance: first launch sign in and tap Allow location access; test precise, approximate-only, denial then retry, permanent denial/settings, disabled GPS, timeout, switching to precise in settings and returning, app/account changes while requesting, Explore map/list usable with approximate warning, inaccurate/stale emergency and contribution blocked, web/PWA and native map regression. Native build/permission dialogs and real GPS remain unverified after this change.

Coarse location is approximate; fine location is more precise. See [Capacitor Geolocation](https://capacitorjs.com/docs/v8/apis/geolocation) and [Android runtime location permissions](https://developer.android.com/develop/sensors-and-location/location/permissions/runtime).

### C5. Native behavior

| Task | Files |
|---|---|
| C5.1 — Android Back and modal dismissal (implemented; device acceptance pending) | src/composables/useAndroidBack.ts, src/App.vue, AddPlacePage.vue, SettingsPage.vue |
| C5.2 — Refresh on app resume (implemented; device acceptance pending) | src/composables/useNativeApp.ts, src/App.vue |
| C5.3 — External map navigation (implemented; device acceptance pending) | src/services/navigation.ts, src/components/WalkingDirectionsButton.vue, src/views/EmergencyPage.vue |
| C5.4 — System bars and safe areas (implemented; device acceptance pending) | capacitor.config.ts, MainActivity.java, styles.xml, src/main.ts, src/theme/variables.css |
| C5.5 — Keyboard (implemented; device acceptance pending) | AndroidManifest.xml, src/composables/useAndroidKeyboard.ts, src/App.vue |
| C5.6 — Persistent settings (implemented; device acceptance pending) | src/composables/usePersistedRef.ts, src/views/ExplorePage.vue, settings store |
| C5.7 — Network status (implemented; device acceptance pending) | src/composables/useNativeNetwork.ts, useNetwork.ts, src/services/connectivity.ts, App.vue, online action boundaries |
| C5.8 — Hide PWA install prompt (implemented; device acceptance pending) | src/main.ts, vite.config.ts, scripts/build-native.mjs |
| C5.9 — Disable native service worker registration (implemented; device acceptance pending) | capacitor.config.ts, vite.config.ts, scripts/build-native.mjs, scripts/verify-native.mjs, package.json |
| C5.10 — Native authentication | Supabase session storage, system browser OAuth/PKCE, app callback/deep links, email verification/recovery and logout; test emulator and device where available |

Application lifecycle describes opening, closing, backgrounding and resuming an app.

App Launcher is already installed for A5.6; @capacitor/app 8.1.3 is now installed for C5.1 (Back and future lifecycle events). Optional compatible packages: @capacitor/browser (external web pages), @capacitor/network (connectivity), @capacitor/preferences (settings), @capacitor/status-bar, @capacitor/splash-screen, @capacitor/camera (later), @capacitor/haptics (vibration feedback).

#### C5.1 — Android Back (implemented)
- [x] Add @capacitor/app 8.1.3, aligned with Capacitor 8, and sync native Gradle references. Register a native listener to enable Capacitor's DOM Back event; navigation is handled only in Ionic. Release the listener on app teardown.
- [x] Ionic overlays (filters, rating, reporting and native Ionic selects/alerts) keep their priority above page handlers. Active Add CR pin editing cancels only the unconfirmed pin; existing form/confirmed pin remains. Settings Back cancels an inline edit or confirmation before returning to Profile. Pending Add CR and Settings operations consume Back while working. Hidden retained pages do not intercept it.
- [x] At Explore/Welcome root, Back minimizes the app rather than exiting or signing out. Profile/Add CR return to Explore; Settings returns to Profile; Details/Emergency use Ionic history when available, with Explore as the direct-entry fallback. Auth operations in progress consume Back; recovery lock remains intact when minimizing. Existing router guards and web/iOS behavior unchanged.
- [x] TypeScript and production demo build, 449/449 automated tests (20 new Back policy/registration cases), PWA verification and Android sync passed; Android SDK/device build not run in the automation workspace.
- [ ] Consolidated C7 acceptance: Android system Back/gesture closes each open modal without leaving the page; close an Ionic select/alert before leaving its parent; cancel only the Add CR map draft and preserve form/confirmed pin; cancel Settings edit/logout/delete confirmation without submitting; Back during pending Add CR/Settings submission does not navigate; Profile/Add CR return to Explore, Settings to Profile, Details/Emergency return to previous screen (Explore fallback if opened directly); Explore/Welcome minimize and reopening restores the app; login/register/forgot/verify Back uses safe destinations, callback/recovery does not bypass auth; keyboard hides first on device; browser/PWA Back remains unchanged. Test both portrait and landscape on Android emulator/device. No native Google OAuth is claimed by this change.

#### C5.2 — Native foreground lifecycle (implemented)
- [x] Reuse @capacitor/app 8.1.3. Subscribe to Android appStateChange and read the initial native state without overriding a newer event. Use native state once known, with browser visibility and persisted pageshow as fallback. Keep browser/PWA and iOS on the browser lifecycle path.
- [x] On a foreground transition, reconcile the existing auth session first using the existing SDK/store policy and throttling, then refresh GPS non-interactively only if the active route and current auth state permit core access. No new polling, OS permission prompt, forced sign-in, update, navigation or draft reset is introduced. Root startup/route/account GPS checks respect known foreground state too; existing page-specific and manual actions are unchanged.
- [x] Coalesce duplicate native/browser events, invalidate a pending foreground refresh when the app backgrounds or unmounts, ignore superseded foreground results before starting GPS, and remove only the lifecycle listener (preserving the C5.1 Back listener). An already-started location request retains the existing bounded timeout/deduplication and account generation checks; no new background tracking.
- [x] TypeScript, 464/464 automated tests (15 new lifecycle cases), production demo build with synthetic public configuration, PWA verification and Android sync passed. No dependency or generated native configuration changes. Android SDK/device compilation remains unverified in the automation workspace.
- [ ] Consolidated C7 acceptance: test normal signed-in cold start, Home/Recent Apps, Back-minimize/reopen, lock/unlock, return from Maps and Android Settings, multiple rapid switches, expiry/invalid session, offline and reconnect, login/recovery pages, GPS denied/approximate/precise and changed permission, no unsolicited permission dialog, no duplicate refresh, preserved map/list selection or Add CR draft when the session remains eligible, and web/PWA regression. No real Android lifecycle, external Maps handoff or native OAuth tested yet.

#### C5.3 — External map navigation (implemented)
- [x] Retain A5.6 universal HTTPS Google Maps walking-directions URL (api=1, destination coordinates, travelmode=walking). It requires no API key or metered routing API; Android resolves the link to Maps or a browser according to installed apps and link preferences. App Launcher 8.0.2 opens the external activity without querying packages; keep native and web/PWA paths separate. A successful launch is not proof that a route loaded or the user arrived.
- [x] Preserve the chosen Emergency restroom ID across transient GPS-origin changes and loading results after C5.2 foreground refresh, including the first option after launch. Drop it only on a settled, current-origin eligible search that excludes it; explicit refresh still resets choice. Retain all existing GPS, availability and result guards.
- [x] Retain retry and selectable HTTPS link on native launch failure; add Copy link with device clipboard or manual selection fallback, and recheck the same candidate guard before copying. Suppress stale failure messages if the destination changes. No new dependency, API key, native package queries or permissions.
- [x] TypeScript, 470/470 automated tests (6 new navigation/selection/clipboard cases), production demo build with synthetic public configuration, PWA verification and Android sync passed. Android SDK compilation and actual native launch remain unverified.
- [ ] Consolidated C7 acceptance: from Details and Emergency verify installed/enabled Maps and disabled/absent Maps browser fallback, correct destination/walking mode, device link preferences, no Maps/browser handler, launch failure retry and clipboard/selection, stale GPS guard, rapid tap prevention, Back/Home return and current eligible candidate retention after refreshed GPS, fallback when candidate is no longer eligible, offline warning, sample pin notice, portrait/landscape and browser/PWA links. Real OS handoff and clipboard behavior remain device checks.

#### Registration password requirements (owner-reported fix, implemented)
- [x] Registration now displays the password requirements before submission: at least eight characters, uppercase, lowercase, digit and a supported symbol. Associate the hint with the password field for accessibility. Shared client validation matches the Supabase character groups and rejects weak new passwords before calling signup/updateUser; use the same rule and visible hint for password reset. Existing login passwords are not subjected to the new-password rule.
- [ ] Confirm the Supabase project's Auth password settings enforce the same eight-character minimum and character groups on the server; project configuration was not changed by this repository update. Consolidated acceptance: read hint before typing, reject each missing requirement, accept a compliant password, preserve show/hide, exact matching and existing login, test reset and verify provider confirmation. Web production deployment not performed here.

#### C5.4 — System bars and safe areas (implemented)
- [x] Use Capacitor 8's built-in SystemBars with CSS inset handling and viewport-fit cover hint. Keep both bars visible with dark icons on the existing light Taevago canvas, even when the device is in dark mode. Enable AndroidX edge-to-edge through WindowCompat; retain a dark navigation bar fallback on API 24–25 where dark navigation glyphs are unsupported. Use explicit light native theme. No full dark theme, no additional Capacitor status-bar dependency or API 36 opt-out.
- [x] Mark only Android webviews with native-android; bound the application and overlays to remaining inset values on all four sides, zero the Ionic inset variables inside that native safe rectangle to prevent double padding. Older WebViews rely on Capacitor's native padding; browser/PWA layout and desktop frame remain unchanged.
- [ ] Consolidated C7 acceptance: top/bottom system bars and gestures remain visible and legible, landscape side navigation, notch/camera cutout, older and current WebView sizes, light and dark device settings, Emergency red toolbar, all tabs and overlay widths, rotation and no duplicate gaps. Android build/runtime verification remains required.

#### C5.5 — Keyboard (implemented)
- [x] Set Android adjustResize; built-in SystemBars already handles IME insets, so do not add a conflicting fullscreen keyboard workaround or separate keyboard plugin. Keep Ionic scroll assist and add Android-only focused-input visibility correction after focus/viewport resize settles. Scroll only the containing IonContent and only as needed, skipping hidden retained pages and removing listeners on teardown.
- [x] Password fix plus C5.4–C5.5 batch: TypeScript, 492/492 automated tests (22 new), production demo build with synthetic public configuration, PWA verification and Android sync passed. Native Java/Gradle compilation, device insets and actual keyboard behavior remain unverified in the automation workspace.
- [ ] Consolidated C7 acceptance: type in Register/Login/Reset, Settings display name/delete password, Add CR name/location/price, Rate and Report textareas; focused controls accessible, scroll while keyboard open, manual Back hides keyboard first, submit/cancel actions reachable, rotation while typing, no permanent gaps after keyboard closes, no unexpected horizontal overflow; browser/PWA regression.

#### C5.6 — Persistent settings (implemented)
- [x] Pin Capacitor Preferences 8.0.2. Persist the device-level non-sensitive Explore Map/List choice, using native Preferences and validated best-effort migration of its existing localStorage value, with serialized writes and delayed hydration protection; web/PWA use localStorage. Offline cold start prefers List without overwriting the saved choice just by restoring it. Keep developer settings development-only and account data, filters, GPS and credentials out of Preferences; filters still reset on account change.
- [ ] Consolidated C7 acceptance: change Map/List, force-stop/reopen and restart device, verify restored preference; offline list, invalid values, storage failure and web/PWA regression. Uninstall clears native preferences.

#### C5.7 — Network status (implemented)
- [x] Pin Capacitor Network 8.0.2. Shared native connection state with one app-level listener and status refresh on resume, browser hint fallback, race-safe status updates, per-listener cleanup. Feed query online manager and existing authentication reconnect flow; reuse network hint at map, account and other existing online action boundaries. Mock repository still works offline; no shared data synchronization or guarantee of reachability.
- [ ] Consolidated C7 acceptance: airplane mode, Wi-Fi/cellular transitions, disconnect/reconnect, status banner, map picker, auth and profile operations, resume and no duplicate reconnect; test browser fallback and real remote failures.

#### C5.8–C5.9 — Native-only build and PWA isolation (implemented)
- [x] Android now bundles dist-native (supersedes original C1/C3 dist instruction). npm run android:sync builds the separate production-mode native output, verifies it, then syncs. It does not deploy or modify web dist. Native artifact contains no PWA manifest, service worker, Workbox runtime or injected registration. Suppress native install prompt event and keep existing native worker registration/update guard; web/PWA still build to dist with existing verification. No global cache deletion or remote app URL.
- [x] Batch automated verification: 502/502 tests (10 new preference/network cases), TypeScript, separate synthetic-config native and web production builds, native artifact verification, Android sync and PWA verification passed. SDK compilation and actual device lifecycle/reconnect/storage remain unverified.
- [ ] Consolidated C7 acceptance: inspect native assets, no install or web update prompt, no app worker registration, offline native shell, web install/update behavior unchanged. Verify physical devices and APK compilation.

C5.10 remains the next Android-specific implementation task. Owner now has testers and requested shared CRs; prioritize Phase D shared-data prerequisites next rather than treating a demo APK as a real shared database. Manual acceptance remains deferred to the end.

### C6. Branding
- Reuse the approved B3 icon artwork; platform-specific files are still required.
- [ ] Add launcher icons: android/app/src/main/res/mipmap-*/.
- [ ] Add startup graphics: android/app/src/main/res/drawable*/.
- [ ] Verify name and appearance: android/app/src/main/res/values/strings.xml, styles.xml, capacitor.config.ts.

A splash screen is the temporary screen shown during startup.

### C7. Physical Android testing
- [ ] Install and launch without desktop frame.
- [ ] Test precise/approximate GPS, denial and disabled GPS.
- [ ] Verify emergency search uses current location.
- [ ] Verify Maps opens and Android Back works.
- [ ] Test dialogs, keyboard and system bars.
- [ ] Test resume, persistent settings and offline launch.
- [ ] Build and install release APK.

APK is a directly installable Android package. AAB is an Android bundle intended for Play distribution. Direct APK testing does not require Play Console.

## 7. Phase D — Public release prerequisites

Phases A–C use a labeled demo; B5A introduces real mandatory accounts and profiles before B6. Shared restroom records remain Phase D. Do not present mock locations as real restroom information.

**Owner-reported tester blocker (2026-12-23):** Users cannot see one another's CR submissions because repositories/index.ts always selects mock repositories and repositories/mock/db.ts stores a separate localStorage database per account and origin/device. Supabase currently has accounts/profiles only. Updated demo notice to explicitly explain local-only submissions. No records deleted, demo seeds removed, data mode switched, or existing submissions uploaded. Prioritize D1–D3 before further shared-data testing; D4 removes sample seeds from the real-data path, starts with real contributed/imported records only and preserves provenance. Apply migrations in the intended test Supabase project with server-side access controls, two-account cross-device tests and moderation/privacy prerequisites; do not simply set VITE_DATA_SOURCE=supabase before the backend is implemented. Old mock submissions require explicit, verified re-submission rather than automatic migration.

### D1. Shared Supabase data — SQL acceptance passed by owner (2026-12-23)
- [x] Reuse the B5A Supabase client and account/profile foundation; no additional npm dependency is necessary.
- [x] Implement `src/repositories/supabase/SupabasePlaceRepository.ts`, `SupabaseReviewRepository.ts`, `SupabaseProfileRepository.ts` and `SupabaseReportRepository.ts`; errors never fall back to mock data.
- [x] Add `supabase/migrations/20261223000100_shared_restrooms.sql` for empty places, reviews, feature_votes, confirmations and reports tables, foreign keys, constraints, indexes, RLS and authenticated read RPCs. Do not change the applied profiles migration. No sample data is inserted or migrated.
- [x] Update `src/repositories/index.ts`, `src/repositories/types.ts`, `src/config/environmentPolicy.ts`, `.env.example`; reuse the existing Supabase package in package.json and add `npm run verify:shared-migration` for static checks. The shared source is available only in local development, without developer tools or GPS bypass. Release mode remains mock/demo.
- [x] Consider PostGIS. D1 uses a latitude index and great-circle distance check (bounded to 3 km); reassess PostGIS/GiST when real dataset size and search performance warrant it.
- [x] Add client adapter/configuration tests and rollback-only database security test `supabase/tests/shared_restrooms_security.sql`.
- [x] Owner confirmed the initial migration and follow-up `20261223000200_fix_create_place_coordinates.sql` were applied and the D1 SQL security test passed on the Taevago test Supabase project. Real authenticated API/cross-device verification is still pending.
- [ ] Confirm the shared development preview with two verified accounts during D2/D3 acceptance. Do not change Vercel or Android configuration yet.

D1 implemented checked read RPCs and prepared write RPCs for Add CR, review, confirmation and report with no client execute grant. D2/D3 supersede the D1 signatures with account-bound endpoints and an explicit contributor test allowlist. RLS plus explicit table privilege revocation blocks direct table access; the read endpoints check verified server identity and hide moderated-hidden places. D2/D3 must review identity binding, grants, request races, duplicate rules, proximity, abuse/rate limits, retention and points/trust before opening writes. D4/D5 must address real-data provenance, user-facing privacy and moderation before tester/public rollout. D1 alone does not make users' existing local submissions visible to each other.

A database table organizes related records. A migration records database structure changes. An RPC is a function the app calls on the database server. PostGIS adds geographical search capabilities. See `supabase/README.md` for setup and security checks.

### D2. Production account integration (authentication moved to B5A) — implemented; live acceptance pending
- [x] Reuse B5A mandatory authentication, profiles, recovery, logout and authenticated deletion; no anonymous core access.
- [x] Bind every shared RPC to `expected_owner` checked against the verified server identity (`auth.uid()`); remove unbound D1 signatures. No client-supplied author, status, rating total or points.
- [x] Protect account-switch races during GPS refresh and API calls; shared writes fail immediately offline instead of pausing/retrying; UI cache cleanup on account change preserved. No mock-data fallback or automatic migration.
- [x] Mask other accounts' creator/reviewer/confirmation IDs in shared results; preserve distinct confirmation totals. Profiles and reports remain private; server-only direct CRUD restrictions and RLS retained.
- [x] Add private owner-managed test contributor allowlist with RLS, no default members, account deletion cascade and explicit approved-client write RPC grants. Verified nonmembers may read but cannot contribute through the API. The allowlist is independent of the frontend build gate.
- [x] Verify synthetic deletion relationships and derived aggregate recalculation in embedded PostgreSQL with simulated Auth; real Auth API/deletion and cross-account/on-device acceptance pending.
- [x] Apply D2/D3 migration in the dedicated Taevago test project, run SQL suite and approve intended verified test accounts (owner-reported 2026-12-23).
- [ ] Perform real two-account reads/writes, account isolation, deletion and failure-path tests — step-by-step script: [D2_D3_ACCEPTANCE.md](D2_D3_ACCEPTANCE.md) (14 checks).

### D3. Server-side rules — implemented; live acceptance pending
- [x] 150m server-side proximity for new places, reviews and confirmations; invalid coordinates rejected. Reports may be submitted remotely and do not count as visits. GPS coordinates can still be spoofed.
- [x] Per-user transaction locks enforce rolling 24-hour caps: 5 added places, 20 reviews, 30 **direct** confirmations, 10 reports; same reason/target report cannot be repeated within 24 hours. Place creation has an additional cross-account transaction lock for duplicate checks; review and confirmation lock the target row. Concurrency stress testing on real Supabase pending.
- [x] 50m duplicate search includes visible closed restrooms. Identical normalized names cannot be submitted again within 50m even with acknowledgement; differently named nearby CRs require acknowledgement. A location may contain multiple distinct restrooms.
- [x] 30-day review cooldown, one confirmation per other account, no creator self-review or self-confirmation. Reviews may confirm a place but cannot earn a second confirmation reward. Two distinct confirmations are required for derived live status, regardless of contributor trust; no automatic promotion from reports. A removed confirmation can return a user-submitted place to pending.
- [x] Server-computed points (20 per added place, 10 per review, 3 per direct confirmation) and newcomer/regular/Tae Hero at 0/5/25 accepted non-hidden contributions. Trust is informational, not permission to skip moderation. D5 must finalize moderation/approval rewards; do not represent points as proof of restroom accuracy.
- [x] New immutable migration `supabase/migrations/20261223000300_account_bound_contributions.sql`; rollback-only role/identity, read/write, allowlist, cooldown, cap, aggregate, privacy and deletion suite `supabase/tests/account_bound_contributions.sql`. Local 522 application tests, static migration checks and SQL migrations/suites on embedded PostgreSQL with simulated Supabase roles passed. No real Supabase credentials or deployment used.
- [ ] Apply D2/D3 migration and execute new SQL test on actual test Supabase. D1's old security test is historical and must not be rerun after D2/D3 replace the old signatures. Confirm true API and concurrent cap/duplicate behavior; test with real accounts before switching hosted data source.
- [ ] D4/D5 real data provenance, moderation and privacy acceptance before hosted/Android shared-data rollout; no sample records transferred. Release build remains demo/mock.
- Files: src/constants/rules.ts, src/repositories/supabase/, src/config/queryDefaults.ts, src/services/errors.ts, src/services/placeView.ts, src/types/index.ts, contribution UI, supabase/migrations/, supabase/tests/, supabase/README.md.

Row Level Security (RLS) controls which database records a user can read or modify. GPS can be manipulated; proximity alone does not prove a visit. Never expose a privileged Supabase service-role key in frontend code.

### D4. Initial real restroom data (real map moved to A5)
- [ ] Evaluate importing public toilet locations from OpenStreetMap using Overpass API (a geographic data query service).
- [ ] Import in controlled batches rather than querying public servers on each app opening; comply with ODbL licensing and attribution, track provenance and deduplicate.
- [ ] Store locations in Supabase after D1; distinguish unverified imports from community-verified locations. Do not assume hours, cleanliness or access.
- [ ] Support user submissions and moderation, including collecting and correcting reported opening schedules, exceptions and access details; preserve explicit unknown availability until reliable data exists.
- Files: supabase/migrations/, proposed import script under scripts/, src/repositories/supabase/, src/types/index.ts.
- Consider paid in-app walking routing only if needed after launch.

### D5. Moderation and privacy — implemented; live acceptance pending
Owner decisions (2026-12-23): in-app moderator page; moderators approved by the owner in SQL; owner supplies Privacy Policy/Terms text (pages built, wording not drafted).
- [x] Report review and moderation workflow: migration `supabase/migrations/20261224000100_moderation.sql` adds a private moderator list (empty by default), report status (open/resolved/dismissed), private audit log and six RPCs (one access check plus five moderator-only). In-app **Moderation** page (Settings → Moderation, moderators only): open reports oldest first without reporter identities; hide / mark closed / restore a restroom; permanently remove a review; mark handled / dismiss a report; list of hidden or closed restrooms to restore. Offline actions fail instead of queuing.
- [x] Rollback-only SQL suite `supabase/tests/moderation_security.sql` (anonymous/non-moderator/unverified/spoofed identity denied, queue privacy, validation, side effects on votes/confirmations/points, audit log, deletion cascade). Passed together with the B5A and D2/D3 suites on embedded PostgreSQL; `npm run verify:shared-migration` extended; 534 app tests, typecheck, build and PWA checks pass.
- [ ] Apply the D5 migration on the test project, run the SQL suite, approve a moderator and run checks M1–M10 in [D2_D3_ACCEPTANCE.md](D2_D3_ACCEPTANCE.md#d5-moderation-acceptance-after-20261224000100_moderationsql).
- [x] Public `/privacy` and `/terms` pages (reachable without an account; linked from Settings → About and Register). They show "not published yet" until text is added to `src/content/legal.ts` (plain text only, never HTML).
- [ ] Owner supplies Privacy Policy and Terms text (explain location, account and content collection; consider review against the Philippine Data Privacy Act before public release).
- [ ] Photos: not implemented. If added later, allow entrance/signage only; avoid photos of people inside restrooms.
- Moderator rewards/points policy: unchanged; hidden content no longer earns points (derived). No automatic hiding from report counts.
- Files: supabase/migrations/20261224000100_moderation.sql, supabase/tests/moderation_security.sql, src/repositories/supabase/SupabaseModerationRepository.ts, src/composables/moderation.ts, src/views/ModerationPage.vue, src/views/LegalPage.vue, src/content/legal.ts, src/views/SettingsPage.vue, src/router/index.ts, src/config/authRoutes.ts, vercel.json, vite.config.ts.

User-generated content is information contributed by users.

## Phase E — Screenshot-based user guide (user-requested)

### E1. Create the illustrated Taevago user guide
- [ ] Create `docs/USER_GUIDE.md` with real, captioned screenshots saved under `docs/user-guide/screenshots/`; link the guide from README.md. Use plain language and step-by-step instructions for nontechnical phone users.
- [ ] Cover opening the web app, mandatory registration/login, Google sign-in, verification/recovery, logout/account deletion, PWA installation, direct Android APK installation (when available), location permission and what to do when GPS/connection is unavailable.
- [ ] Cover Explore map/list, map groups, radius, filters/recenter, TAE NA! emergency options and walking directions, restroom Details/scheduled open, closing soon, unknown and closed/access/verification status, rating, confirmation, reporting (including Something else), Add CR/GPS or map picker/duplicate check, Profile/points, offline behavior and help. Explain actual walking directions vs straight-line distance.
- [ ] Include screenshots of the actual tested app in phone portrait, with selected landscape/Android permission or installation examples where helpful. Pair each screenshot with the relevant instruction and descriptive alt text; use callouts only when needed. No fabricated or conceptual screenshots.
- [ ] Capture a labeled demo guide after A–C UI and installation flows stabilize during consolidated acceptance; refresh screenshots after Phase D changes for accounts/authentication, real data, moderation and privacy, before public release. Clearly distinguish demo data (not for real navigation) and actual verified data.
- [ ] Keep credentials, personal GPS coordinates, identifying information and unrelated notifications out of screenshots. Use a controlled test/demo account and test location. Record build/version, verification date and screenshot platform; re-capture after material UI changes.
- [ ] Review guide on mobile, ensure screenshots match current labels, steps and destinations, and verify Markdown links. Optionally export a printable PDF once the guide is finalized.

### E2. Maintain the guide
- [ ] Make guide accuracy a release checklist item; update affected sections and screenshots for each user-visible change. Do not publish the full guide as completed until actual screenshots and instructions have been reviewed.

### Play Store promotional materials (owner-requested; drafts)

- [x] P1–P3 — Listing/feature graphic and six screenshot layout drafts; save the original generated artwork, preview and editable templates under [docs/marketing](marketing/README.md).
- [ ] P4–P5 — Capture actual accepted Android screens and export final listing screenshots after C/D acceptance. Do not upload conceptual placeholders.
- [x] P6 — Draft listing copy and test-distribution demo disclosure saved in the marketing folder; review against the finished build before publishing.
- [ ] P7 — Optional additional marketing artwork/video; deferred.
- [ ] Final Play listing policy/accuracy review; no upload or public release yet.

## 8. Recommended order and estimates

| Order | Task | Rough effort |
|---|---|---|
| 1 | Baseline, mobile layout and viewport | Part of 2–3 days |
| 1a | B3 icon design, favicon and reusable assets | Implemented; manifest wiring completed in B1–B2 |
| 2 | Location and emergency reliability | Part of 2–3 days |
| 2a | Real map, markers, location picker and navigation | 2–5 days (rough estimate) |
| 3 | B5A — Supabase Auth, profiles and mandatory accounts | Re-estimate after provider setup |
| 4 | Deploy authenticated labeled demo and PWA | 1–2 days |
| 5 | Generate and test Android APK | 1–3 days |
| 6 | Shared Supabase restroom data and production account integration | Re-estimate after schema design |
| 7 | Initial restroom data import and verification | Estimate after data audit |
| 8 | Moderation and consolidated acceptance/release testing | 2–5 days (re-estimate based on deferred manual checks) |
| 9 | Screenshot-based user guide and review (Phase E; capture during acceptance) | Roughly 0.5–1 day after UI stabilizes; update after production changes |

Original estimates (before moving real maps earlier): installable prototype roughly 4–8 working days; add approximately 2–5 days for the expanded A5 map work. Public MVP (minimum viable product, the smallest useful release): roughly 12–25 days. Estimates assume a solo developer and a successful baseline build; exclude verified restroom data collection, ongoing moderation, major dependency migration issues and Play approval.

### Final consolidated acceptance (user decision)

- [ ] Execute deferred A5.1 checklist and A5.2–A6 feature checks.
- [ ] Execute B5A authentication acceptance, A7, B7 and C7 checks, plus all Phase D production-data, moderation and privacy checks as applicable to the intended release.
- [ ] Verify icon rendering in the browser, PWA and Android launcher; repeat regression checks for previously accepted A1–A4.
- [ ] Resolve failures and rerun affected tests before public release. Deferred manual checks are not treated as passed.
- [ ] Capture/review actual screenshots and complete the versioned user guide (Phase E), with demo warnings and final instructions reflecting the tested build.

## 9. Resources

- [Ionic Vue](https://ionicframework.com/docs/vue/overview)
- [Capacitor 8](https://capacitorjs.com/docs/v8)
- [Android integration](https://capacitorjs.com/docs/android)
- [Capacitor Geolocation 6](https://capacitorjs.com/docs/v6/apis/geolocation)
- [Capacitor App Launcher 6](https://capacitorjs.com/docs/v6/apis/app-launcher)
- [Google Maps URLs (walking directions)](https://developers.google.com/maps/documentation/urls/get-started)
- [Vite PWA](https://vite-pwa-org.netlify.app/)
- [Supabase](https://supabase.com/docs)
- [PostGIS](https://supabase.com/docs/guides/database/extensions/postgis)
- [MapLibre GL JS](https://maplibre.org/maplibre-gl-js/docs/)

## 10. Final assessment and limitations

Keep Ionic Vue and TypeScript. Capacitor is already configured, so a separate Android frontend is unnecessary. A PWA and APK are realistic after setup and build verification. The project is not ready for public use until real location, data, availability, maps or a reliable list alternative, authentication and moderation are addressed.

This is a source-based review, not a runtime test. The build, automated tests, actual screen rendering and physical Android behavior were not verified. New paths, provider choices, settings and estimates are proposals. This Markdown document adapts the original review into static tables and checklists; interactive diagrams and controls are omitted. No application code or dependencies were changed as part of the review.

### B5A live registration smoke test — 2026-12-22

Owner reported 15/15 passed: default Welcome, registration navigation, real signup, confirmation email delivery, confirmation callback, Auth user creation, automatic profile row, login, Explore navigation, actual display name, actual email, zero initial demo points, zero initial contributions, session persistence after refresh and after browser restart. This confirms the tested single-account localhost flow. B5A.12 automated verification passed; two-account isolation, password recovery, account deletion, hosted redirects and public email delivery readiness remain separate acceptance requirements.

### B5A.14 UI refinement (owner request)

Remove redundant signed-in continue screen; automatically enter Explore on normal login, preserve safe deep links. Profile gear opens separate protected Settings with edit display name (existing profile RLS), verified email, logout, deletion and developer tools. Keep deletion discoverable and confirmation unchanged. Other page redesigns deferred. Local verification pending.

- B5A.14 verification hotfix: owner reported TS2345 in OAuth authorization URL validation. Reuse resolveSupabaseConfig to validate optional environment values and compare against its normalized origin. Local verification pending.

- Owner accepted B5A.14 Profile/Settings refinement: 16/16 checks passed, including typecheck, automated tests, build, PWA verification, direct Explore entry, Settings navigation, display-name persistence, logout/deletion confirmation and development tools. OAuth provider configuration and live Google sign-in acceptance remain pending. Other UX redesigns deferred.

- Owner confirmed B5A.14 configuration 17/17 passed: frontend typecheck/tests/build/PWA, Google Cloud testing audience/test users/web client/origins/Supabase redirect, Google provider credentials and both localhost callback URLs. Live Google signup/login/cancel, account linking, isolation and Google-only password setup/deletion remain pending. No application changes.

- B5A.14 live callback hotfix: owner reported Google callback stuck on completion. Preserve root Ionic outlet identity on initial successful authentication; still invalidate it on existing account access loss/switch. Scrub callback URL with history.replaceState instead of same-page router navigation, guard unmounted completion and expose fallback after 30 seconds (does not cancel SDK request). Local regression and live verification pending.

- B5A.14 second callback hotfix: live screenshot showed successful token response but callback remained visible. After validated SDK exchange use full same-origin location.replace to safe destination rather than Ionic router navigation; add non-sensitive stage diagnostics and timeout with fresh-login link. Underlying cause not independently reproduced; SDK exchange may still stall. Local verification pending. Never include token response bodies in screenshots.

- B5A.14 callback verification — 2026-12-23: owner confirmed 6/6 passed: latest GitHub changes pulled, production preview rebuilt, DevTools Bypass for network enabled, new Google progress messages visible, Explore opened automatically in the same tab, Google account information displayed on Profile and session persisted after refresh. The successful run establishes the fresh-build localhost flow; stale PWA assets were suspected but not independently established as the sole cause. Retest with bypass disabled after the current worker is active; remaining OAuth edge cases are tracked above. No runtime changes in this update.

- Owner confirmed the subsequent normal PWA login with DevTools Bypass for network disabled succeeded. B5A.14 localhost smoke accepted. Remaining Google scenarios stay in B5A.16/consolidated acceptance; hosted/native redirect work remains B6/C5.

### B5A.15 deferred offline browser acceptance

Use production preview with the current worker active and a disposable verified test account. Do not edit or share tokens to force expiry.

- [ ] Sign in online, open Explore/Profile, then disconnect: local sample data and demo contributions remain available while the SDK session is eligible; offline notice appears.
- [ ] Reload offline (previously cached app, eligible SDK-restored session); no live map or profile freshness promise. If the SDK requires refresh and cannot restore a usable session, Login must remain gated.
- [ ] Signed-out offline browser cannot enter protected deep links, submit login/register, start Google OAuth, or complete recovery/verification.
- [ ] Settings disables display-name editing/deletion offline; no remote write is scheduled. Existing local demo actions remain labeled local.
- [ ] After natural access-token expiry offline, protected pages and repository actions are blocked; reconnect and verify SDK refresh or login recovery.
- [ ] Reconnect before expiry: account refreshes through Supabase, offline notice clears, profile can load online; account stays isolated.
- [ ] Disconnect and log out: protected content is removed, fresh offline navigation cannot restore the signed-out session; if remote revocation was not confirmed, UI must make that clear.
- [ ] Test recovery/deleted-account locks, cross-tab signout and Google/email login regression; no response-body screenshots or token logging.

### B5A.16 consolidated security acceptance (live checks deferred)

Use disposable test accounts and normal service-worker behavior; never capture or share token response bodies, authentication codes, passwords or private keys.

- [ ] Create two verified test accounts using the real Auth API; confirm each profile row is created and each account can only read/update its own profile via actual provider requests (previous rollback-only SQL check passed; these live API checks remain unverified).
- [ ] Cancel Google sign-in, retry an expired/used callback, and confirm no unintended navigation or account switch. Test existing-email linking and Google-only password setup/deletion using disposable accounts.
- [ ] Complete verification and password reset, then try protected deep links while recovery is pending; ensure no stale session or other-account page is restored.
- [ ] Test account switches/signout in multiple tabs during ordinary use; verify local data, GPS, query caches and account-specific profile content are isolated.
- [ ] Repeat login and callbacks with PWA worker active; trigger a waiting update during sign-in, session refresh, and account changes and verify there is no automatic reload. In normal idle Explore the safe update prompt may appear.
- [ ] Inspect cache storage to confirm only static app assets are stored, never authentication/API responses. Verify callback URL cleanup without sharing sensitive screenshots; repeat B5A.15 offline acceptance.
- [ ] Before public release, verify hosted security headers, Supabase RLS/deletion behavior and legal consent requirements. Native OAuth callback remains Phase C5. Do not publish real account/API secrets in client bundles or logs.
