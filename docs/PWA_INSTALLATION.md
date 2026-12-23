# Taevago — B7 PWA installation

The hosted **demo** is https://taevago-demo.vercel.app/. Use designated test accounts only. This app still uses sample restroom data; do not depend on it for real restroom navigation. A PWA is a website that can be installed to a home screen without an app store. It is not the Capacitor Android package planned for Phase C.

## iPhone (Safari)

1. Open the demo URL in Safari itself, not an email or another app's embedded browser.
2. Open Share (on recent iOS layouts it may be under the Page Menu).
3. Select Add to Home Screen. If the option is missing, check Edit Actions at the bottom of the Share menu.
4. Name the app Taevago; turn on Open as Web App if that option is available.
5. Tap Add and open the Taevago icon from the home screen.
6. Sign in using a designated test account in the installed app if needed. Do not assume the Safari login session or local demo data automatically transfers to the installed context.

Expected: approved Taevago icon, standalone app without normal Safari address bar, no desktop phone frame, Explore after successful login, GPS permission when appropriate and demo warning visible.

[Apple instructions](https://support.apple.com/guide/iphone/open-as-web-app-iphea86e5236/ios)

## Android (Chrome)

1. Open the demo URL in Chrome.
2. Open the three-dot menu and choose Install app or Add to Home screen > Install (label varies by Chrome version).
3. Follow the confirmation screen and launch the installed icon. If only a website shortcut is offered, record it separately; it does not prove standalone PWA installation.

Expected: approved Taevago launcher icon and standalone display. No Play Store account, APK or Capacitor build is needed for this step.

[Google Chrome instructions](https://support.google.com/chrome/answer/9658361?co=GENIE.Platform%3DAndroid)

## Desktop diagnostics

Open the demo in Chrome or Edge, then DevTools > Application > Manifest. Check Taevago name, standalone display, start URL /, and approved icons. Under Service Workers, confirm the worker is activated and controlling the app after online launch/reload. Do not leave Bypass for network enabled during normal verification. Inspect only public metadata; never share auth response bodies, tokens or credentials in screenshots.

## Consolidated acceptance (deferred)

Run on iPhone and Android when available. Record device, OS/browser version, deployed commit and pass/fail/not tested:
- [ ] Demo opens via HTTPS and hosted manifest, icon and worker load.
- [ ] Install option available, approved icon visible and app launches standalone.
- [ ] Login works, session persists on relaunch if valid, protected routes remain protected and no desktop preview frame appears.
- [ ] Permission-granted GPS, map and list, compact empty state, filters, details and emergency button remain functional; demo labels remain visible.
- [ ] After an online launch and service worker activation, close and relaunch offline. An eligible cached session can use the local shell/demo data where GPS is available; expired sessions must not bypass auth. Offline remote map tiles, sign-in and profile refresh are not guaranteed; confirm truthful warnings/list fallback. Reconnect and retry.
- [ ] Direct route and refresh work, including a direct protected route when signed out.
- [ ] Test update prompt with a subsequent real changed deployment (not merely refresh); Later does not force a reload; accepted update loads the new app, preserving appropriate data. Do not force update during an auth callback, contribution or emergency flow.
- [ ] Confirm latest map layout and display name remain correct; test Settings rename and switching accounts.

The repository's existing build verification command checks static PWA artifacts: `npm run build` then `npm run verify:pwa`. This is not proof of device installation, hosted worker activation or offline behavior. If the app is installed with an old version, first use the in-app update prompt when offered. Do not clear site data unless explicitly prepared to lose local demo records and sessions.

After implementation, continue with C1/C2 Capacitor Android preparation on feat/mobile-readiness. Keep main unchanged; full device acceptance remains pending until recorded.
