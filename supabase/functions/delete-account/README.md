# Deploy and verify delete-account

Use only the dedicated Taevago development project. From the repository root run:

```powershell
npx supabase login
npx supabase functions deploy delete-account --project-ref YOUR_DEV_PROJECT_REF
```

Keep JWT verification enabled. The function uses the runtime-provided SUPABASE_URL, SUPABASE_ANON_KEY and SUPABASE_SERVICE_ROLE_KEY (legacy keys must be available). Never copy service_role into VITE_ variables, browser code or chat. If legacy keys are disabled, adapt to the runtime publishable/secret key dictionaries before deployment.

Test with disposable accounts only: cancel, wrong password, correct password, anonymous call, extra target ID rejected, account A cannot delete B, Auth user and profile gone, local A data removed, B preserved, reload and login rejected. Verify failure cases where refresh revocation succeeds but deletion fails (sign in again and retry). Existing access tokens may remain valid until expiry. Provider backups/logs and other devices are outside current cleanup. OAuth-only deletion needs provider reauthentication before B5A.14 is accepted. No production deployment yet.
