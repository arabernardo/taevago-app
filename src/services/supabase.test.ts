import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const { createClient } = vi.hoisted(() => ({ createClient: vi.fn() }))
vi.mock('@supabase/supabase-js', () => ({ createClient }))

beforeEach(() => {
  vi.resetModules()
  createClient.mockReset()
  vi.stubEnv('VITE_SUPABASE_URL', 'https://example.supabase.co')
  vi.stubEnv('VITE_SUPABASE_PUBLISHABLE_KEY', 'sb_publishable_test')
})
afterEach(() => vi.unstubAllEnvs())

describe('shared Supabase client', () => {
  it('is lazy and reuses a single client with persistent PKCE auth', async () => {
    const instance = {}
    createClient.mockReturnValue(instance)
    const { getSupabaseClient } = await import('./supabase')
    expect(createClient).not.toHaveBeenCalled()
    expect(getSupabaseClient()).toBe(instance)
    expect(getSupabaseClient()).toBe(instance)
    expect(createClient).toHaveBeenCalledOnce()
    expect(createClient).toHaveBeenCalledWith(
      'https://example.supabase.co', 'sb_publishable_test',
      { auth: { persistSession: true, autoRefreshToken: true, flowType: 'pkce', detectSessionInUrl: false } },
    )
  })
  it.each(['', 'sb_secret_invalid'])('rejects invalid configuration before SDK initialization: %s', async (key) => {
    vi.stubEnv('VITE_SUPABASE_PUBLISHABLE_KEY', key)
    const { getSupabaseClient } = await import('./supabase')
    expect(() => getSupabaseClient()).toThrow()
    expect(createClient).not.toHaveBeenCalled()
  })
})
