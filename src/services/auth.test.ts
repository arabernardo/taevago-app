import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
const auth = vi.hoisted(() => ({
  getSession: vi.fn(), refreshSession: vi.fn(), onAuthStateChange: vi.fn(), signInWithPassword: vi.fn(),
  signUp: vi.fn(), updateUser: vi.fn(), signOut: vi.fn(), signInWithOAuth: vi.fn(),
}))
const invoke = vi.hoisted(() => vi.fn())
vi.mock('./supabase', () => ({ getSupabaseClient: () => ({ auth, functions: { invoke } }) }))
import { authService } from './auth'

beforeEach(() => vi.resetAllMocks())
afterEach(() => vi.unstubAllEnvs())
describe('auth service', () => {
  it('restores the SDK session', async () => {
    const session = { user: { id: 'a' } }
    auth.getSession.mockResolvedValue({ data: { session }, error: null })
    expect(await authService.restoreSession()).toBe(session)
  })
  it('delegates reconnect refresh to the SDK without copying refresh tokens', async () => {
    const session = { user: { id: 'a' } }
    auth.refreshSession.mockResolvedValue({ data: { session }, error: null })
    expect(await authService.refreshSession()).toBe(session)
    expect(auth.refreshSession).toHaveBeenCalledWith()
  })
  it('cleans up subscriptions', () => {
    const unsubscribe = vi.fn()
    auth.onAuthStateChange.mockReturnValue({ data: { subscription: { unsubscribe } } })
    authService.subscribe(vi.fn())()
    expect(unsubscribe).toHaveBeenCalledOnce()
  })
  it('trims email but not password', async () => {
    auth.signInWithPassword.mockResolvedValue({ data: { session: null }, error: null })
    await authService.login(' a@example.com ', ' password ')
    expect(auth.signInWithPassword).toHaveBeenCalledWith({ email: 'a@example.com', password: ' password ' })
  })
  it('sends profile metadata and fixed callback; reports verification needed', async () => {
    auth.signUp.mockResolvedValue({ data: { session: null }, error: null })
    expect(await authService.register({ email: ' a@example.com ', password: 'Taevago1!', displayName: ' Alice ' }))
      .toEqual({ needsEmailVerification: true })
    expect(auth.signUp).toHaveBeenCalledWith({
      email: 'a@example.com', password: 'Taevago1!',
      options: { data: { display_name: 'Alice' }, emailRedirectTo: new URL('/auth/callback', window.location.origin).href },
    })
  })
  it('blocks weak new passwords before calling the provider', async () => {
    await expect(authService.register({ email: 'a@example.com', password: 'password123', displayName: 'Alice' })).rejects.toThrow('at least 8')
    await expect(authService.updatePassword('password123')).rejects.toThrow('at least 8')
    expect(auth.signUp).not.toHaveBeenCalled()
    expect(auth.updateUser).not.toHaveBeenCalled()
  })
  it('rejects blank names before calling SDK', async () => {
    await expect(authService.register({ email: 'a@example.com', password: 'Taevago1!', displayName: ' ' })).rejects.toThrow()
    expect(auth.signUp).not.toHaveBeenCalled()
  })
  it('propagates provider failure and requests local signout', async () => {
    auth.signOut.mockResolvedValue({ error: new Error('failed') })
    await expect(authService.logout()).rejects.toThrow('failed')
    expect(auth.signOut).toHaveBeenCalledWith({ scope: 'local' })
  })
})

describe('Google OAuth authorization destination', () => {
  const origin = 'https://example.supabase.co'
  beforeEach(() => {
    vi.stubEnv('VITE_SUPABASE_URL', origin)
    vi.stubEnv('VITE_SUPABASE_PUBLISHABLE_KEY', 'sb_publishable_test')
  })
  it('only opens the configured HTTPS authorization endpoint', async () => {
    auth.signInWithOAuth.mockResolvedValue({ data: { url: origin + '/auth/v1/authorize?provider=google' }, error: null })
    expect(await authService.googleSignIn()).toBe(origin + '/auth/v1/authorize?provider=google')
    expect(auth.signInWithOAuth).toHaveBeenCalledWith({
      provider: 'google', options: {
        redirectTo: new URL('/auth/google-callback', window.location.origin).href,
        skipBrowserRedirect: true, queryParams: { prompt: 'select_account' },
      },
    })
  })
  it.each(['https://elsewhere.test/auth/v1/authorize', 'http://example.supabase.co/auth/v1/authorize',
    origin + '/auth/v1/token', 'https://user:password@example.supabase.co/auth/v1/authorize',
    origin + '/auth/v1/authorize#fragment'])('rejects unsafe OAuth URL %s', async url => {
    auth.signInWithOAuth.mockResolvedValue({ data: { url }, error: null })
    await expect(authService.googleSignIn()).rejects.toThrow('Invalid authorization destination')
  })
})

describe('account deletion API contract', () => {
  it('sends only the bearer session, password and explicit confirmation, never a target user ID', async () => {
    invoke.mockResolvedValue({ data: { deleted: true }, error: null })
    await authService.deleteAccount('fixture-access-token', 'fixture-password')
    expect(invoke).toHaveBeenCalledWith('delete-account', {
      headers: { Authorization: 'Bearer fixture-access-token' },
      body: { password: 'fixture-password', confirmation: 'DELETE' },
    })
  })
  it('does not report deletion success on a provider failure or ambiguous reply', async () => {
    invoke.mockResolvedValueOnce({ data: { deleted: true }, error: new Error('private detail') })
    await expect(authService.deleteAccount('fixture', 'fixture')).rejects.toThrow('Account deletion failed')
    invoke.mockResolvedValueOnce({ data: { deleted: false }, error: null })
    await expect(authService.deleteAccount('fixture', 'fixture')).rejects.toThrow('Account deletion failed')
  })
})
