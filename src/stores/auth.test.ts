import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, disposePinia, setActivePinia, type Pinia } from 'pinia'
import type { Session } from '@supabase/supabase-js'
import type { AuthListener } from '@/types/auth'
const service = vi.hoisted(() => ({
  subscribe: vi.fn(), restoreSession: vi.fn(), refreshSession: vi.fn(), login: vi.fn(), register: vi.fn(), logout: vi.fn(),
  exchangeConfirmationCode: vi.fn(), resendConfirmation: vi.fn(),
  requestPasswordReset: vi.fn(), updatePassword: vi.fn(), deleteAccount: vi.fn(), googleSignIn: vi.fn(),
}))
vi.mock('@/services/auth', () => ({ authService: service }))
import { useAuthStore } from './auth'
import { rememberGoogleAttempt, clearGoogleAttempt } from '@/config/googleAuth'

let pinia: Pinia
let listener: AuthListener
const unsubscribe = vi.fn()
const session = { user: { id: 'a' }, expires_at: 9999999999 } as Session
beforeEach(() => {
  localStorage.removeItem('taevago.recovery.pending')
  vi.resetAllMocks()
  pinia = createPinia()
  setActivePinia(pinia)
  service.subscribe.mockImplementation((fn: AuthListener) => { listener = fn; return unsubscribe })
  service.restoreSession.mockResolvedValue(null)
})
afterEach(() => disposePinia(pinia))

describe('auth state foundation', () => {
  it('starts idle, restores once and deduplicates initialization', async () => {
    const store = useAuthStore()
    expect(store.status).toBe('idle')
    service.restoreSession.mockResolvedValue(session)
    await Promise.all([store.initialize(), store.initialize()])
    expect(store.user?.id).toBe('a')
    expect(store.hasSession).toBe(true)
    expect(service.subscribe).toHaveBeenCalledOnce()
    expect(service.restoreSession).toHaveBeenCalledOnce()
  })
  it('does not overwrite a newer event with a stale restoration result', async () => {
    let finish!: (value: Session | null) => void
    service.restoreSession.mockImplementation(() => new Promise(resolve => { finish = resolve }))
    const store = useAuthStore()
    const pending = store.initialize()
    await Promise.resolve()
    listener('SIGNED_IN', session)
    listener('INITIAL_SESSION', null)
    finish(null)
    await pending
    expect(store.user?.id).toBe('a')
  })
  it('handles token refresh, recovery and signout events', async () => {
    const store = useAuthStore()
    await store.initialize()
    listener('SIGNED_IN', session)
    listener('TOKEN_REFRESHED', { ...session, access_token: 'new' })
    expect(store.session?.access_token).toBe('new')
    listener('PASSWORD_RECOVERY', session)
    expect(store.recoveryPending).toBe(true)
    listener('SIGNED_OUT', null)
    expect(store.status).toBe('signed-out')
    expect(store.recoveryPending).toBe(false)
  })
  it('sanitizes initialization failure and allows retry', async () => {
    service.restoreSession.mockRejectedValueOnce(new Error('private detail'))
    const store = useAuthStore()
    await store.initialize()
    expect(store.status).toBe('error')
    expect(store.error).not.toContain('private detail')
    expect(unsubscribe).toHaveBeenCalledOnce()
    await store.initialize()
    expect(store.status).toBe('signed-out')
  })
  it('does not fabricate a session for email registration', async () => {
    service.register.mockResolvedValue({ needsEmailVerification: true })
    const store = useAuthStore()
    expect(await store.register({ email: 'a@example.com', password: 'password', displayName: 'Alice' }))
      .toEqual({ needsEmailVerification: true })
    expect(store.hasSession).toBe(false)
  })
  it('prevents overlapping auth actions and clears busy on failure', async () => {
    const store = useAuthStore()
    service.login.mockRejectedValue(new Error('private detail'))
    const first = store.login('a@example.com', 'password')
    await expect(store.login('b@example.com', 'password')).rejects.toThrow('busy')
    await expect(first).rejects.toThrow('Could not log in')
    expect(store.error).not.toContain('private detail')
    expect(store.busy).toBe(false)
  })
  it('clears session after successful logout and unsubscribes on disposal', async () => {
    const store = useAuthStore()
    service.restoreSession.mockResolvedValue(session)
    await store.initialize()
    service.logout.mockResolvedValue(undefined)
    await store.logout()
    expect(store.hasSession).toBe(false)
    store.$dispose()
    expect(unsubscribe).toHaveBeenCalledOnce()
    listener('SIGNED_IN', session)
    expect(store.session).toBeNull()
  })
})

describe('email confirmation session snapshot', () => {
  const verified = { ...session, user: { ...session.user, email_confirmed_at: '2026-12-22T00:00:00Z' } }
  it('accepts the SDK result when no auth event arrives and signs out', async () => {
    service.exchangeConfirmationCode.mockResolvedValue(verified)
    service.logout.mockResolvedValue(undefined)
    const store = useAuthStore()
    await store.exchangeConfirmationCode('example-code')
    expect(service.logout).toHaveBeenCalledOnce()
    expect(store.session).toBeNull()
  })
  it('accepts a matching newer authentication event', async () => {
    service.exchangeConfirmationCode.mockImplementation(async () => {
      listener('SIGNED_IN', verified)
      return verified
    })
    service.logout.mockResolvedValue(undefined)
    const store = useAuthStore()
    await store.exchangeConfirmationCode('example-code')
    expect(service.logout).toHaveBeenCalledOnce()
    expect(store.session).toBeNull()
  })
  it('does not overwrite a newer signed-out event', async () => {
    service.exchangeConfirmationCode.mockImplementation(async () => {
      listener('SIGNED_IN', verified)
      listener('SIGNED_OUT', null)
      return verified
    })
    const store = useAuthStore()
    await expect(store.exchangeConfirmationCode('example-code')).rejects.toThrow('Could not complete email confirmation')
    expect(service.logout).not.toHaveBeenCalled()
    expect(store.session).toBeNull()
  })
  it('rejects a different account returned by an auth event', async () => {
    service.exchangeConfirmationCode.mockImplementation(async () => {
      listener('SIGNED_IN', { ...verified, user: { ...verified.user, id: 'b' } })
      return verified
    })
    const store = useAuthStore()
    await expect(store.exchangeConfirmationCode('example-code')).rejects.toThrow('Could not complete email confirmation')
    expect(service.logout).not.toHaveBeenCalled()
    expect(store.user?.id).toBe('b')
  })
  it('does not overwrite a different account that arrives during confirmation logout', async () => {
    service.exchangeConfirmationCode.mockResolvedValue(verified)
    service.logout.mockImplementation(async () => {
      listener('SIGNED_IN', { ...verified, user: { ...verified.user, id: 'b' } })
    })
    const store = useAuthStore()
    await expect(store.exchangeConfirmationCode('example-code')).rejects.toThrow('Could not complete email confirmation')
    expect(store.user?.id).toBe('b')
  })
  it('rejects a recovery session even if the email is confirmed', async () => {
    service.exchangeConfirmationCode.mockImplementation(async () => {
      listener('PASSWORD_RECOVERY', verified)
      return verified
    })
    const store = useAuthStore()
    await expect(store.exchangeConfirmationCode('example-code')).rejects.toThrow('Could not complete email confirmation')
    expect(service.logout).not.toHaveBeenCalled()
    expect(store.recoveryPending).toBe(true)
  })
})

describe('password recovery', () => {
  const verified = { ...session, user: { ...session.user, email_confirmed_at: '2026-12-22T00:00:00Z' } }
  it('returns neutral response on provider rejection and applies cooldown', async () => {
    service.requestPasswordReset.mockRejectedValue(new Error('unknown account'))
    const store = useAuthStore()
    await store.requestPasswordReset('a@example.com')
    await expect(store.requestPasswordReset('a@example.com')).rejects.toThrow()
    expect(service.requestPasswordReset).toHaveBeenCalledOnce()
  })
  it('rejects password update without a recovery exchange', async () => {
    service.restoreSession.mockResolvedValue(verified)
    const store = useAuthStore()
    await expect(store.finishPasswordRecovery('password123', 'password123')).rejects.toThrow()
    expect(service.updatePassword).not.toHaveBeenCalled()
  })
  it('locks recovery then updates and signs out', async () => {
    service.exchangeConfirmationCode.mockResolvedValue(verified)
    service.updatePassword.mockResolvedValue(undefined)
    service.logout.mockResolvedValue(undefined)
    const store = useAuthStore()
    await store.beginPasswordRecovery('code')
    expect(store.recoveryPending).toBe(true)
    expect(store.recoveryReady).toBe(true)
    await store.finishPasswordRecovery('password123', 'password123')
    expect(service.updatePassword).toHaveBeenCalledWith('password123')
    expect(store.hasSession).toBe(false)
    expect(store.recoveryReady).toBe(false)
    expect(localStorage.getItem('taevago.recovery.pending')).toBeNull()
  })
  it('does not sign out a different account that arrives during password update', async () => {
    service.exchangeConfirmationCode.mockResolvedValue(verified)
    service.updatePassword.mockImplementation(async () => {
      listener('SIGNED_IN', { ...verified, user: { ...verified.user, id: 'b' } })
    })
    const store = useAuthStore()
    await store.beginPasswordRecovery('code')
    await expect(store.finishPasswordRecovery('password123', 'password123')).rejects.toThrow('Could not finish password reset')
    expect(service.logout).not.toHaveBeenCalled()
    expect(store.user?.id).toBe('b')
    expect(store.recoveryReady).toBe(false)
    expect(localStorage.getItem('taevago.recovery.pending')).toBe('1')
  })
  it('does not erase a different account that arrives during recovery logout', async () => {
    service.exchangeConfirmationCode.mockResolvedValue(verified)
    service.updatePassword.mockResolvedValue(undefined)
    service.logout.mockImplementation(async () => {
      listener('SIGNED_IN', { ...verified, user: { ...verified.user, id: 'b' } })
    })
    const store = useAuthStore()
    await store.beginPasswordRecovery('code')
    await expect(store.finishPasswordRecovery('password123', 'password123')).rejects.toThrow('Could not finish password reset')
    expect(store.user?.id).toBe('b')
    expect(localStorage.getItem('taevago.recovery.pending')).toBe('1')
  })
  it('rejects expired recovery link', async () => {
    service.exchangeConfirmationCode.mockRejectedValue(new Error('expired'))
    const store = useAuthStore()
    await expect(store.beginPasswordRecovery('code')).rejects.toThrow()
    expect(store.recoveryReady).toBe(false)
  })
  it('restores a recovery lock but not the password-update grant after reload', async () => {
    localStorage.setItem('taevago.recovery.pending', '1')
    service.restoreSession.mockResolvedValue(verified)
    const store = useAuthStore()
    await store.initialize()
    expect(store.recoveryPending).toBe(true)
    expect(store.recoveryReady).toBe(false)
  })
})

describe('session lifecycle reconciliation', () => {
  const verified = { ...session, user: { ...session.user, email_confirmed_at: '2026-12-22T00:00:00Z' } }
  it('preserves a valid session and deduplicates foreground checks', async () => {
    service.restoreSession.mockResolvedValue(verified)
    const store = useAuthStore()
    await store.initialize()
    await Promise.all([store.reconcileSession(true), store.reconcileSession(true)])
    expect(service.restoreSession).toHaveBeenCalledTimes(2)
    expect(store.canAccessCore()).toBe(true)
  })
  it('does not overwrite a newer cross-tab signout', async () => {
    service.restoreSession.mockResolvedValue(verified)
    const store = useAuthStore()
    await store.initialize()
    let finish!: (value: Session) => void
    service.restoreSession.mockImplementationOnce(() => new Promise<Session>(resolve => { finish = resolve }))
    const pending = store.reconcileSession(true)
    await Promise.resolve()
    listener('SIGNED_OUT', null)
    finish(verified)
    await pending
    expect(store.canAccessCore()).toBe(false)
    expect(store.session).toBeNull()
  })
  it('accepts a refreshed session without losing eligibility', async () => {
    service.restoreSession.mockResolvedValue(verified)
    const store = useAuthStore()
    await store.initialize()
    service.restoreSession.mockResolvedValue({ ...verified, access_token: 'refreshed' })
    await store.reconcileSession(true)
    expect(store.session?.access_token).toBe('refreshed')
    expect(store.canAccessCore()).toBe(true)
  })
  it('retains valid local state on transient failure but blocks expired state', async () => {
    service.restoreSession.mockResolvedValue(verified)
    const store = useAuthStore()
    await store.initialize()
    service.restoreSession.mockRejectedValue(new Error('network'))
    await store.reconcileSession(true)
    expect(store.canAccessCore()).toBe(true)
    listener('TOKEN_REFRESHED', { ...verified, expires_at: 1 })
    await store.reconcileSession(true)
    expect(store.canAccessCore()).toBe(false)
  })
  it('does not reconcile offline or during recovery', async () => {
    service.restoreSession.mockResolvedValue(verified)
    const store = useAuthStore()
    await store.initialize()
    const online = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
    try { await store.reconcileSession(true); expect(service.restoreSession).toHaveBeenCalledOnce() }
    finally { online.mockRestore() }
    listener('PASSWORD_RECOVERY', verified)
    await store.reconcileSession(true)
    expect(service.restoreSession).toHaveBeenCalledOnce()
    expect(store.canAccessCore()).toBe(false)
  })
  it('detects a recovery marker from another tab before a new repository action', async () => {
    service.restoreSession.mockResolvedValue(verified)
    const store = useAuthStore()
    await store.initialize()
    localStorage.setItem('taevago.recovery.pending', '1')
    await store.reconcileSession()
    expect(store.coreAllowed).toBe(false)
    expect(store.canAccessCore()).toBe(false)
  })
})

describe('explicit recovery marker cleanup', () => {
  const verified = { ...session, user: { ...session.user, email_confirmed_at: '2026-12-22T00:00:00Z' } }
  it('clears the recovery marker after explicit logout', async () => {
    localStorage.setItem('taevago.recovery.pending', '1')
    service.restoreSession.mockResolvedValue(verified)
    service.logout.mockResolvedValue(undefined)
    const store = useAuthStore()
    await store.initialize()
    expect(store.recoveryPending).toBe(true)
    await store.logout()
    expect(localStorage.getItem('taevago.recovery.pending')).toBeNull()
    expect(store.recoveryPending).toBe(false)
  })
  it('retains the recovery marker if logout fails', async () => {
    localStorage.setItem('taevago.recovery.pending', '1')
    service.restoreSession.mockResolvedValue(verified)
    service.logout.mockRejectedValue(new Error('network'))
    const store = useAuthStore()
    await store.initialize()
    await expect(store.logout()).rejects.toThrow('Could not log out')
    expect(localStorage.getItem('taevago.recovery.pending')).toBe('1')
    expect(store.canAccessCore()).toBe(false)
  })
  it('retains a cross-tab recovery marker during empty session initialization', async () => {
    localStorage.setItem('taevago.recovery.pending', '1')
    const store = useAuthStore()
    await store.initialize()
    expect(store.session).toBeNull()
    expect(localStorage.getItem('taevago.recovery.pending')).toBe('1')
  })
})

describe('account deletion', () => {
  const verified = { ...session, access_token: 'token', user: { ...session.user, email_confirmed_at: '2026-12-22' } }
  beforeEach(() => localStorage.removeItem('taevago.deleted.a'))
  afterEach(() => localStorage.removeItem('taevago.deleted.a'))
  it('requires explicit confirmation and an eligible session', async () => {
    service.restoreSession.mockResolvedValue(verified)
    const store = useAuthStore(); await store.initialize()
    await expect(store.deleteAccount('password', 'delete')).rejects.toThrow()
    expect(service.deleteAccount).not.toHaveBeenCalled()
  })
  it('removes only the deleted account data after server success', async () => {
    service.restoreSession.mockResolvedValue(verified)
    service.deleteAccount.mockResolvedValue(undefined)
    service.logout.mockResolvedValue(undefined)
    localStorage.setItem('taevago.demo.v1.account.a', 'demo-a')
    localStorage.setItem('taevago.demo.v1.account.b', 'demo-b')
    const store = useAuthStore(); await store.initialize()
    await expect(store.deleteAccount('password', 'DELETE')).resolves.toEqual({ localCleanupComplete: true })
    expect(service.deleteAccount).toHaveBeenCalledWith('token', 'password')
    expect(localStorage.getItem('taevago.demo.v1.account.a')).toBeNull()
    expect(localStorage.getItem('taevago.demo.v1.account.b')).toBe('demo-b')
    expect(store.canAccessCore()).toBe(false)
    listener('SIGNED_IN', verified)
    expect(store.canAccessCore()).toBe(false)
    localStorage.removeItem('taevago.demo.v1.account.b')
  })
  it('retains local data on server rejection', async () => {
    service.restoreSession.mockResolvedValue(verified)
    service.deleteAccount.mockRejectedValue(new Error('private detail'))
    const store = useAuthStore(); await store.initialize()
    localStorage.setItem('taevago.demo.v1.account.a', 'demo-a')
    await expect(store.deleteAccount('bad', 'DELETE')).rejects.toThrow('Could not delete account')
    expect(localStorage.getItem('taevago.demo.v1.account.a')).toBe('demo-a')
    expect(store.canAccessCore()).toBe(true)
    localStorage.removeItem('taevago.demo.v1.account.a')
  })
})

describe('Google OAuth', () => {
  const verified = { ...session, user: { ...session.user, email_confirmed_at: '2026-12-22', identities: [{ provider: 'google' }] } } as Session
  beforeEach(clearGoogleAttempt)
  afterEach(clearGoogleAttempt)
  it('starts a signed-out Google attempt', async () => {
    service.googleSignIn.mockResolvedValue('https://example.test/authorize')
    const store = useAuthStore()
    await expect(store.startGoogleSignIn('/emergency')).resolves.toBe('https://example.test/authorize')
    expect(service.googleSignIn).toHaveBeenCalledOnce()
  })
  it('exchanges a Google callback and retains the session', async () => {
    rememberGoogleAttempt('/tabs/profile')
    service.exchangeConfirmationCode.mockResolvedValue(verified)
    const store = useAuthStore()
    await expect(store.completeGoogleSignIn('code')).resolves.toBe('/tabs/profile')
    expect(store.canAccessCore()).toBe(true)
    expect(service.logout).not.toHaveBeenCalled()
  })
  it('rejects callback without local attempt', async () => {
    const store = useAuthStore()
    await expect(store.completeGoogleSignIn('code')).rejects.toThrow()
    expect(service.exchangeConfirmationCode).not.toHaveBeenCalled()
  })
  it('consumes the attempt and does not expose provider errors after exchange rejection', async () => {
    rememberGoogleAttempt('/tabs/explore')
    service.exchangeConfirmationCode.mockRejectedValue(new Error('sensitive provider detail'))
    const store = useAuthStore()
    await expect(store.completeGoogleSignIn('code')).rejects.toThrow('Could not complete Google sign-in')
    expect(store.error).not.toContain('sensitive provider detail')
    expect(store.canAccessCore()).toBe(false)
    await expect(store.completeGoogleSignIn('code')).rejects.toThrow()
    expect(service.exchangeConfirmationCode).toHaveBeenCalledOnce()
  })
  it('rejects cancellation without exchanging code', async () => {
    rememberGoogleAttempt('/tabs/explore')
    const store = useAuthStore()
    await expect(store.completeGoogleSignIn(null)).rejects.toThrow()
    expect(service.exchangeConfirmationCode).not.toHaveBeenCalled()
  })
})

describe('offline account policy', () => {
  const verified = { ...session, user: { ...session.user, email_confirmed_at: '2026-12-22' } }
  it('restores a verified unexpired SDK session offline without a second token store', async () => {
    const online = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
    try {
      service.restoreSession.mockResolvedValue(verified)
      const store = useAuthStore()
      await store.initialize()
      expect(store.canAccessCore()).toBe(true)
      expect(store.coreAllowed).toBe(true)
      expect(service.refreshSession).not.toHaveBeenCalled()
    } finally { online.mockRestore() }
  })

  it.each([null, { ...verified, expires_at: 1 }, { ...verified, user: { id: 'a' } } as Session])(
    'does not admit missing, expired or unverified local sessions (%j)', async value => {
      const online = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
      try {
        service.restoreSession.mockResolvedValue(value)
        const store = useAuthStore()
        await store.initialize()
        expect(store.canAccessCore()).toBe(false)
        expect(store.coreAllowed).toBe(false)
      } finally { online.mockRestore() }
    },
  )

  it('blocks all online account operations before touching the SDK', async () => {
    const online = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
    try {
      const store = useAuthStore()
      const operations = [
        () => store.login('a@example.com', 'password'),
        () => store.register({ email: 'a@example.com', displayName: 'Alice', password: 'password' }),
        () => store.startGoogleSignIn('/tabs/explore'),
        () => store.completeGoogleSignIn('code'),
        () => store.exchangeConfirmationCode('code'),
        () => store.resendConfirmation('a@example.com'),
        () => store.requestPasswordReset('a@example.com'),
        () => store.beginPasswordRecovery('code'),
        () => store.finishPasswordRecovery('password123', 'password123'),
        () => store.deleteAccount('password', 'DELETE'),
      ]
      for (const action of operations) await expect(action()).rejects.toThrow()
      for (const method of [service.login, service.register, service.googleSignIn, service.exchangeConfirmationCode,
        service.resendConfirmation, service.requestPasswordReset, service.updatePassword, service.deleteAccount]) {
        expect(method).not.toHaveBeenCalled()
      }
      expect(store.busy).toBe(false)
      expect(store.canAccessCore()).toBe(false)
    } finally { online.mockRestore() }
  })

  it('expires a session offline even when there is no SDK event', async () => {
    vi.useFakeTimers()
    const online = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
    try {
      service.restoreSession.mockResolvedValue({ ...verified, expires_at: Date.now() / 1000 + 2 })
      const store = useAuthStore()
      await store.initialize()
      expect(store.coreAllowed).toBe(true)
      await vi.advanceTimersByTimeAsync(3000)
      expect(store.coreAllowed).toBe(false)
      expect(store.canAccessCore()).toBe(false)
      expect(service.refreshSession).not.toHaveBeenCalled()
    } finally { online.mockRestore(); vi.useRealTimers() }
  })

  it('retries a failed initialization and refreshes via the SDK when connectivity returns', async () => {
    const store = useAuthStore()
    service.restoreSession.mockRejectedValueOnce(new Error('offline'))
    await store.initialize()
    expect(store.coreAllowed).toBe(false)
    service.restoreSession.mockResolvedValue(verified)
    service.refreshSession.mockResolvedValue({ ...verified, access_token: 'new' })
    await Promise.all([store.reconnectSession(), store.reconnectSession()])
    expect(service.refreshSession).toHaveBeenCalledOnce()
    expect(store.canAccessCore()).toBe(true)
    expect(store.session?.access_token).toBe('new')
  })

  it('does not restore an account revoked during reconnect', async () => {
    service.restoreSession.mockResolvedValue(verified)
    service.refreshSession.mockImplementation(async () => { listener('SIGNED_OUT', null); return verified })
    const store = useAuthStore()
    await store.initialize()
    await store.reconnectSession()
    expect(store.canAccessCore()).toBe(false)
    expect(store.session).toBeNull()
  })

  it('fails closed if an expired session cannot be refreshed', async () => {
    service.restoreSession.mockResolvedValue({ ...verified, expires_at: 1 })
    service.refreshSession.mockRejectedValue(new Error('offline'))
    const store = useAuthStore()
    await store.initialize()
    await store.reconnectSession()
    expect(store.canAccessCore()).toBe(false)
  })

  it('allows SDK local logout offline even if server revocation fails', async () => {
    const online = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
    try {
      service.restoreSession.mockResolvedValue(verified)
      service.logout.mockImplementation(async () => { listener('SIGNED_OUT', null); throw new Error('offline') })
      const store = useAuthStore()
      await store.initialize()
      await expect(store.logout()).resolves.toEqual({ localOnly: true })
      expect(store.canAccessCore()).toBe(false)
      expect(store.session).toBeNull()
    } finally { online.mockRestore() }
  })
})
