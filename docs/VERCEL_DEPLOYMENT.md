# B6 — Deploy the authenticated demo to Vercel

## Scope and safety

Deploy the current `feat/mobile-readiness` checkout, not `main`. This is a
dedicated personal test project on Vercel, **not a public product launch**.
Restrooms, contributions, ratings and points remain labeled local sample data.
Do not advertise the URL as a real restroom finder. Keep the Google app in
Testing and email delivery limited to designated test accounts; neither is
a substitute for restricting site access.

Use Vercel's Hobby plan only if the project meets its current personal,
non-commercial terms and quotas. Avoid paid options unless you intend to pay.
Use Deployment Protection for test access wherever available. On Hobby,
Standard Protection protects non-production-domain URLs; it does not protect
the production domain. The `noindex` header only discourages search indexing,
not access. If a publicly reachable demo domain is unacceptable, do not
promote/assign it; verify protection on the unique deployment URL first.

## B6.1 — Repository preparation

`vercel.json` specifies Vite, `npm ci`, `npm run build && npm run verify:pwa`
and the `dist` output. A rewrite serves the frontend HTML for an actual app
route while leaving the browser URL alone. Only existing Vue routes are
rewritten, including the three auth callbacks; missing assets and API routes
are not sent the HTML shell. The root is served by the static index file.

Headers disallow embedding in other websites, referrer sharing and search
indexing, prevent MIME-type sniffing, and request revalidation of the service
worker and manifest. Callback responses request no-store. These are baseline
headers, not complete security hardening; CSP review and real hosted header
verification remain pending. The service worker caches only the static app
shell; no Supabase responses are cached. `.vercelignore` excludes local env
files, docs/marketing and native directories from CLI source uploads.

## B6.2 — Create/link the Vercel project

Use the CLI (command-line interface) from the local Taevago folder to avoid
automatically importing/deploying the default main branch. Log into your
own Vercel account; no token needs to be shared in chat.

```powershell
git switch feat/mobile-readiness
git pull origin feat/mobile-readiness
git status --short
npx vercel login
npx vercel link
```

Select your personal scope, and create a dedicated project (suggested name
`taevago-demo`, or another available name). If a Taevago demo project already
exists, link it instead only if you intend to deploy to it. For a new project
select the current folder as the root, Vite framework, and decline automatic
Git connection if offered until branch tracking is checked. Do not change
existing unrelated projects. The CLI creates a local ignored `.vercel/` folder.

In the Vercel project dashboard check Settings: framework Vite, root repository
folder, Node.js 22.x, install/build/output settings consistent with vercel.json.
Under Environment Variables add these values to **Production and Preview**:

| Name | Value |
|---|---|
| VITE_APP_MODE | demo |
| VITE_DATA_SOURCE | `supabase` for the shared test release (CRs saved in the database; only accounts on `taevago_private.contribution_testers` can add/rate/confirm), or `mock` for the sample-data demo |
| VITE_SUPABASE_URL | Actual URL from dedicated Taevago development project |
| VITE_SUPABASE_PUBLISHABLE_KEY | Matching public sb_publishable_ key |

Copy the last two from your existing ignored local configuration. These
are client-side PUBLIC values; no service-role/secret key, Google client
secret, SMTP credentials, password or access token belongs in Vite.
The first deployment needs Production values even without --prod.
Do not use env pull to overwrite your existing .env.local.

If you later connect Git, go to Settings → Environments → Production →
Branch Tracking; choose `feat/mobile-readiness` for this dedicated demo
before enabling automatic production deploys. No merge into main is needed.

## B6.3 — Deploy

For a first deployment without assigning the stable production domain yet:

```powershell
npx vercel --prod --skip-domain
```

This creates a production-target build from the checked-out feature branch
without automatically promoting its production domains. Review deployment
protection and test using the unique HTTPS deployment URL. If Vercel
authentication is enabled, sign in to Vercel on the test phone first.
Check the build log for the PWA verification success. If a build fails,
fix the cause, not the release checks. Record the exact deployment URL.

Once you explicitly want a stable, potentially publicly reachable
**demo** domain, use the dashboard's Promote action or the CLI
`npx vercel promote YOUR_DEPLOYMENT_URL`. Do not promote if access must
stay restricted and protection is unavailable. Subsequent `npx vercel deploy`
commands create preview deployments; each can have a different hostname.
Prefer one stable permitted test origin for authentication to avoid
reconfiguring callbacks repeatedly.

## B6.4 / B6.5 — Connect the actual HTTPS origin

Follow [authentication setup](AUTHENTICATION_SETUP_AND_ACCEPTANCE.md).
In the dedicated Supabase project, Authentication → URL Configuration:

- Site URL: exact selected hosted origin (only if it is the intended default).
- Redirect URLs: that origin followed by `/auth/callback`, `/reset-password`
  and `/auth/google-callback`. Keep the existing localhost URLs for local tests.
- Google Auth Platform → Clients → existing Web application client:
  add the exact hosted origin under Authorized JavaScript origins. Retain the
  existing Supabase `/auth/v1/callback` URI as the Google authorized redirect.
  Do not replace it with a Taevago page URL.
- Google remains in Testing. Use only disposable/designated accounts. Do not
  expose token/code response bodies or secrets when reporting issues.

If switching from unique deployment URL to a stable domain, configure the new
origin before testing, then remove obsolete hosted callback allowlist entries
when no longer needed. Never use a blanket wildcard.

## B6.6 — Hosted smoke checks (not yet verified)

- [ ] Deployment source is `feat/mobile-readiness`; build succeeds and reports PWA verification.
- [ ] Confirm HTTPS, selected deployment protection and demo labels.
- [ ] Root, direct Explore/Settings links, refresh, auth callback paths load;
  guests are redirected into auth. No missing script/icon/worker or wrong MIME.
- [ ] Manifest and service worker load, baseline headers present; invalid asset
  and API paths return a real 404, not an HTML app shell.
- [ ] Existing test account login; email confirmation/recovery and Google login
  return to the same hosted origin; logout and session persistence.
- [ ] Verify phone browser GPS permission, map/list, emergency and demo warning.
  Repeat full PWA installation and regression tests at consolidated acceptance.

## References

- [Vercel Vite SPA deployment](https://vercel.com/docs/frameworks/frontend/vite)
- [Vercel CLI project setup](https://vercel.com/docs/projects/deploy-from-cli)
- [Vercel CLI deploy options](https://vercel.com/docs/cli/deploy)
- [Vercel Git branch configuration](https://vercel.com/docs/git)
- [Vercel deployment protection](https://vercel.com/docs/deployment-protection)
