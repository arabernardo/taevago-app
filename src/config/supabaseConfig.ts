export type SupabaseConfig = Readonly<{ url: string; publishableKey: string }>

/** Public frontend configuration only. Never include credentials in error messages. */
export function resolveSupabaseConfig(url?: string, publishableKey?: string): SupabaseConfig {
  const rawUrl = url?.trim()
  const key = publishableKey?.trim()
  if (!rawUrl || !key) {
    throw new Error('Set VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY in .env.local.')
  }
  let parsed: URL
  try {
    parsed = new URL(rawUrl)
  } catch {
    throw new Error('VITE_SUPABASE_URL must be a valid HTTPS project URL.')
  }
  if (parsed.protocol !== 'https:' || parsed.username || parsed.password ||
      parsed.pathname !== '/' || parsed.search || parsed.hash) {
    throw new Error('VITE_SUPABASE_URL must be an HTTPS origin without credentials, path, query or fragment.')
  }
  // Only the modern public key format is supported. Reject secret and legacy JWT keys.
  if (!/^sb_publishable_[A-Za-z0-9_-]+$/.test(key)) {
    throw new Error('VITE_SUPABASE_PUBLISHABLE_KEY must be a public sb_publishable_ key.')
  }
  return Object.freeze({ url: parsed.origin, publishableKey: key })
}
