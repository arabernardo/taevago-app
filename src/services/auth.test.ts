import { beforeEach, describe, expect, it, vi } from 'vitest'
const auth = vi.hoisted(() => ({
  getSession: vi.fn(), refreshSession: vi.fn(), onAuthStateChange: vi.fn(), signInWithPassword: vi.fn(),
  signUp: vi.fn(), signOut: vi.fn(),
}))
vi.mock('./supabase', () => ({ getSupabaseClient: () => ({ auth }) }))
import { authService } from './auth'

beforeEach(() => vi.resetAllMocks())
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
    expect(await authService.register({ email: ' a@example.com ', password: 'password', displayName: ' Alice ' }))
      .toEqual({ needsEmailVerification: true })
    expect(auth.signUp).toHaveBeenCalledWith({
      email: 'a@example.com', password: 'password',
      options: { data: { display_name: 'Alice' }, emailRedirectTo: new URL('/auth/callback', window.location.origin).href },
    })
  })
  it('rejects blank names before calling SDK', async () => {
    await expect(authService.register({ email: 'a@example.com', password: 'password', displayName: ' ' })).rejects.toThrow()
    expect(auth.signUp).not.toHaveBeenCalled()
  })
  it('propagates provider failure and requests local signout', async () => {
    auth.signOut.mockResolvedValue({ error: new Error('failed') })
    await expect(authService.logout()).rejects.toThrow('failed')
    expect(auth.signOut).toHaveBeenCalledWith({ scope: 'local' })
  })
})
