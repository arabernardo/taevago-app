# Taevago (UI-first, mock data)

Ionic Vue + Capacitor + TypeScript. No backend yet: all data comes from an in-memory mock layer (saved to localStorage).

## Run
```bash
npm install
npm run dev          # http://localhost:5173 (use the browser's mobile view)
npm run typecheck
npm test
npm run build
```
Native shells (later): `npx cap add ios` / `npx cap add android`, then `npm run build && npx cap sync`.
Add the iOS `NSLocationWhenInUseUsageDescription` text and the Android location permission before testing real GPS.

## What is in it
| Screen | File |
|---|---|
| Explore (map placeholder + list, filters, big TAE NA! button) | `src/views/ExplorePage.vue` |
| Place details (feature votes, reviews, still here?, report) | `src/views/PlaceDetailPage.vue` |
| Emergency mode (nearest open CR, next option, navigate) | `src/views/EmergencyPage.vue` |
| Add CR (duplicate check, validation) | `src/views/AddPlacePage.vue` |
| Profile (points, trust level, dev tools) | `src/views/ProfilePage.vue` |

## Architecture rules
- **Pages never import a concrete data source.** They use `src/composables/queries.ts` (TanStack Query) which calls `src/repositories/index.ts`.
- `src/repositories/types.ts` = the contract. `src/repositories/mock/*` = today's implementation. Add `src/repositories/supabase/*` later and switch it in `repositories/index.ts` (env `VITE_DATA_SOURCE`).
- `src/components/MapView.vue` is a placeholder. A real map (Google Maps or MapLibre) only has to keep its props/events: `center`, `places`, `radiusM`, `selectedId` in, `select` out.
- Business rules live in `src/constants/rules.ts` and `src/services/*` (scoring, emergency ranking, geo, time). They are pure functions with tests.
- The 150 m proximity rule, daily limit, 30-day review cooldown and "pending until 2 confirmations" are already simulated in the mock repositories. The real backend must enforce them server-side.

## Dev tools (Profile tab)
- Use mock location (Makati): on by default so mock places are always around you.
- Skip the 150 m rule: on by default. Turn it off to see the "too far" error.
- Reset mock data.

## Not built yet (on purpose)
Auth, photo upload and moderation, real map, push, offline cache, i18n (English/Filipino), Supabase.

## Phone frame on desktop

When you open the app in a desktop browser (window wider than 600px), it is shown inside a centered
430px phone-sized frame automatically, so you do not need DevTools device mode.

- Styles: `src/theme/phone-frame.css`, switched on in `src/main.ts`.
- Turn it off for one visit: add `?frame=off` (for example `http://localhost:5173/?frame=off`).
- It never applies to native iOS/Android builds or to a real phone browser.
- To remove it permanently, delete the `web-phone-frame` block in `src/main.ts` and the CSS import.
