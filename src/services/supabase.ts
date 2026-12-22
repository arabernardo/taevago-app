import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { resolveSupabaseConfig } from '@/config/supabaseConfig'

let client: SupabaseClient | undefined

/** One lazily initialized client for authentication and future shared repositories. */
export function getSupabaseClient(): SupabaseClient {
  if (!client) {
    const config = resolveSupabaseConfig(
      import.meta.env.VITE_SUPABASE_URL,
      import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
    )
    client = createClient(config.url, config.publishableKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        flowType: 'pkce',
        // B5A.8/B5A.9/B5A.14 will explicitly handle the callback code.
        detectSessionInUrl: false,
      },
    })
  }
  return client
}
