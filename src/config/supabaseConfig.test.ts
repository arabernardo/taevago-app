import { describe, expect, it } from 'vitest'
import { resolveSupabaseConfig } from './supabaseConfig'

const url = 'https://example.supabase.co'
const key = 'sb_publishable_test_placeholder'

describe('Supabase public configuration', () => {
  it('normalizes a valid HTTPS origin and public key', () => {
    expect(resolveSupabaseConfig('  ' + url + '/ ', ' ' + key + ' ')).toEqual({
      url, publishableKey: key,
    })
  })
  it.each([undefined, '', ' '])('rejects missing URL: %s', (value) => {
    expect(() => resolveSupabaseConfig(value, key)).toThrow('Set VITE_SUPABASE_URL')
  })
  it.each([undefined, '', ' '])('rejects missing key: %s', (value) => {
    expect(() => resolveSupabaseConfig(url, value)).toThrow('Set VITE_SUPABASE_URL')
  })
  it.each(['not a URL', 'http://example.supabase.co', url + '/auth/v1',
    url + '?a=b', url + '#fragment', 'https://user:password@example.supabase.co'])(
    'rejects unsafe or invalid URL: %s', (value) => {
      expect(() => resolveSupabaseConfig(value, key)).toThrow('VITE_SUPABASE_URL')
    },
  )
  it.each(['sb_secret_test', 'eyJlegacyJWT', 'sb_publishable_', 'sb_publishable_bad key'])(
    'rejects unsupported key format: %s', (value) => {
      expect(() => resolveSupabaseConfig(url, value)).toThrow('must be a public')
    },
  )
  it('does not expose rejected credentials in an error', () => {
    expect(() => resolveSupabaseConfig(url, 'sb_secret_sensitive')).not.toThrow('sb_secret_sensitive')
  })
})
