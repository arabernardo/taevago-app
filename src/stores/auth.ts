import { defineStore } from 'pinia'
import { computed, onScopeDispose, ref, shallowRef } from 'vue'
import type { Session } from '@supabase/supabase-js'
import { authService } from '@/services/auth'
import { markRecovery, hasRecoveryMarker, clearRecoveryMarker, RECOVERY_WINDOW_MS, validateNewPassword } from '@/config/passwordRecovery'
import { isDeletedAccount, markDeletedAccount } from '@/config/deletedAccounts'
import { removeAccountDemoData } from '@/repositories/mock/db'
import { clearGoogleAttempt, rememberGoogleAttempt, takeGoogleAttempt } from '@/config/googleAuth'
import { eligibleSession } from '@/config/authAccess'
import type { AuthStatus, RegistrationInput } from '@/types/auth'

function isOnline() { return navigator.onLine !== false }

export const useAuthStore = defineStore('auth', () => {
  const status = ref<AuthStatus>('idle')
  const session = shallowRef<Session | null>(null)
  const busy = ref(false)
  const error = ref('')
  const recoveryPending = ref(false)
  const verificationCooldownUntil = ref(0)
  const resetCooldownUntil = ref(0)
  const recoveryReady = ref(false)
  let recoveryUserId = ''
  let recoveryDeadline = 0
  const user = computed(() => session.value?.user ?? null)
  // A local session is UI state, not proof of server authorization.
  // The UI gate checks expiry at action boundaries; server authorization is separate.
  const hasSession = computed(() => status.value === 'signed-in' && !!session.value)
  const clock = ref(Date.now())
  const sessionChecking = ref(false)
  let reconciliation: Promise<void> | undefined
  let lastCheck = -Infinity
  let reconnectPending = false
  let reconnecting: Promise<void> | undefined
  const timer = setInterval(tickSession, 1000)
  const deletedIds = new Set<string>()
  const accountManaging = ref(false)
  function deleted(id: string | undefined) { return !!id && (deletedIds.has(id) || isDeletedAccount(id)) }
  const coreAllowed = computed(() => status.value === 'signed-in' && (!busy.value || accountManaging.value) && !deleted(session.value?.user.id) && eligibleSession(session.value, recoveryPending.value, clock.value))
  function canAccessCore() {
    return status.value === 'signed-in' && !busy.value && !deleted(session.value?.user.id) && eligibleSession(session.value, recoveryPending.value || hasRecoveryMarker())
  }
  let unsubscribe: (() => void) | undefined
  let initialization: Promise<void> | undefined
  let revision = 0
  let disposed = false

  function tickSession() {
    clock.value = Date.now()
    if (session.value && hasRecoveryMarker()) recoveryPending.value = true
    const expiry = session.value?.expires_at
    if (document.visibilityState !== 'hidden' && typeof expiry === 'number' && expiry * 1000 - clock.value <= 60_000) {
      void reconcileSession()
    }
  }

  /** The SDK owns token persistence and refresh locking. getSession refreshes
   * when needed; do not maintain a second refresh token or refresh loop. */
  function reconcileSession(force = false, refresh = false): Promise<void> {
    clock.value = Date.now()
    if (session.value && hasRecoveryMarker()) recoveryPending.value = true
    if (disposed || busy.value || !unsubscribe || initialization || recoveryPending.value || navigator.onLine === false) return Promise.resolve()
    if (reconciliation) return reconciliation
    if (!force && clock.value - lastCheck < 30_000) return Promise.resolve()
    lastCheck = clock.value
    sessionChecking.value = true
    const started = revision
    reconciliation = Promise.resolve().then(async () => {
      try {
        const restored = refresh && readSession()
          ? await authService.refreshSession()
          : await authService.restoreSession()
        if (!disposed && revision === started) applySession(restored)
      } catch {
        // A transient network failure does not invalidate an otherwise eligible
        // local session. The real clock still blocks access at expiry.
        if (!disposed && revision === started) error.value = 'Could not refresh your session. Retry or sign in again.'
      } finally {
        if (!disposed) { clock.value = Date.now(); sessionChecking.value = false }
        reconciliation = undefined
      }
    })
    return reconciliation
  }

  // A reconnect may arrive during an auth action or ordinary SDK check.
  // Wait for it instead of dropping the reconnect event or overlapping SDK calls.
  function reconnectSession(): Promise<void> {
    if (disposed || navigator.onLine === false) return Promise.resolve()
    if (busy.value) { reconnectPending = true; return Promise.resolve() }
    if (reconnecting) return reconnecting
    reconnecting = Promise.resolve().then(async () => {
      await initialize()
      await reconciliation
      if (disposed || navigator.onLine === false) return
      if (busy.value) { reconnectPending = true; return }
      await reconcileSession(true, true)
    }).finally(() => { reconnecting = undefined })
    return reconnecting
  }

  // Read fresh state after async SDK operations; auth events may change the ref.
  function readSession(): Session | null {
    return session.value
  }

  function applySession(value: Session | null) {
    clock.value = Date.now()
    if (deleted(value?.user.id)) value = null
    session.value = value
    status.value = value ? 'signed-in' : 'signed-out'
    if (!value) {
      recoveryPending.value = false
      recoveryReady.value = false
      recoveryUserId = ''
      recoveryDeadline = 0
      // Do not erase a recovery lock created by another tab during initialization.
    } else if (hasRecoveryMarker()) recoveryPending.value = true
  }

  function initialize(): Promise<void> {
    if (disposed) return Promise.resolve()
    if (initialization) return initialization
    if (unsubscribe) return Promise.resolve()
    status.value = 'loading'
    error.value = ''
    const started = revision
    initialization = Promise.resolve().then(async () => {
      if (disposed) return
      try {
        unsubscribe = authService.subscribe((event, value) => {
          // Synchronous only: never call another Supabase operation here.
          if (disposed) return
          if (event === 'INITIAL_SESSION' && revision !== started) return
          revision++
          if (event === 'PASSWORD_RECOVERY') {
            recoveryPending.value = true
            try { markRecovery() } catch { /* remain blocked in memory */ }
          }
          if (recoveryUserId && value?.user.id !== recoveryUserId) recoveryReady.value = false
          applySession(value)
          error.value = ''
        })
        const restored = await authService.restoreSession()
        if (!disposed && revision === started) applySession(restored)
      } catch {
        if (!disposed && revision === started) {
          unsubscribe?.()
          unsubscribe = undefined
          session.value = null
          status.value = 'error'
          error.value = 'Could not restore your session. Please try again.'
        }
      }
    }).finally(() => { initialization = undefined })
    return initialization
  }

  async function run<T>(operation: () => Promise<T>, message: string, onlineRequired = true): Promise<T> {
    if (disposed || busy.value) throw new Error('Authentication is unavailable or busy.')
    if (onlineRequired && navigator.onLine === false) {
      error.value = 'You are offline. Connect to the internet to continue.'
      throw new Error(error.value)
    }
    busy.value = true
    error.value = ''
    try {
      await initialize()
      await reconciliation
      if (disposed || status.value === 'error' || (onlineRequired && !isOnline())) throw new Error('Authentication unavailable')
      return await operation()
    } catch {
      if (!disposed) error.value = message
      // Do not expose raw provider errors, credentials or tokens to UI.
      throw new Error(message)
    } finally {
      if (!disposed) {
        busy.value = false
        if (reconnectPending) {
          reconnectPending = false
          void reconnectSession()
        }
      }
    }
  }

  function login(email: string, password: string) {
    return run(async () => {
      if (session.value) throw new Error('Sign out before switching accounts')
      const started = revision
      const result = await authService.login(email, password)
      // If no event arrived, use the SDK result; never overwrite a newer event.
      if (!disposed && revision === started) applySession(result)
    }, 'Could not log in. Check your details and try again.')
  }

  function startGoogleSignIn(destination: unknown) {
    return run(async () => {
      if (session.value || recoveryPending.value || navigator.onLine === false) throw new Error('Google sign-in unavailable')
      rememberGoogleAttempt(destination)
      try { return await authService.googleSignIn() }
      catch (cause) { clearGoogleAttempt(); throw cause }
    }, 'Could not start Google sign-in. Try again.')
  }

  function completeGoogleSignIn(code: string | null, progress: (step: string) => void = () => {}) {
    return run(async () => {
      progress('Checking sign-in request…')
      const destination = takeGoogleAttempt()
      if (!destination || !code || session.value || recoveryPending.value || navigator.onLine === false) throw new Error('Google sign-in unavailable')
      const started = revision
      progress('Exchanging code and saving session…')
      const result = await authService.exchangeConfirmationCode(code)
      progress('Validating authenticated session…')
      if (!disposed && revision === started) applySession(result)
      const current = readSession()
      if (!result || !current || current.user.id !== result.user.id ||
          !eligibleSession(current, recoveryPending.value || hasRecoveryMarker()) ||
          deleted(current.user.id) ||
          !current.user.identities?.some(identity => identity.provider === 'google')) {
        throw new Error('Invalid Google session')
      }
      return destination
    }, 'Could not complete Google sign-in. Try again.')
  }

  function register(input: RegistrationInput) {
    return run(async () => {
      if (session.value) throw new Error('Sign out before registering')
      return authService.register(input)
    }, 'Could not create an account. Check your details and try again.')
  }

  function resendConfirmation(email: string) {
    return run(async () => {
      if (session.value || Date.now() < verificationCooldownUntil.value) throw new Error('Resend unavailable')
      // Cool down even on provider rejection to prevent repeated attempts.
      verificationCooldownUntil.value = Date.now() + 60_000
      await authService.resendConfirmation(email)
    }, 'Could not resend confirmation. Please wait and try again.')
  }

  function exchangeConfirmationCode(code: string) {
    return run(async () => {
      if (session.value || recoveryPending.value) throw new Error('Sign out before confirming another account')
      const started = revision
      const result = await authService.exchangeConfirmationCode(code)
      if (!disposed && revision === started) applySession(result)
      const current = readSession()
      if (!result || !current || current.user.id !== result.user.id ||
          !current.user.email_confirmed_at || recoveryPending.value ||
          typeof current.expires_at !== 'number' || current.expires_at <= Date.now() / 1000) {
        throw new Error('Verified session unavailable')
      }
      // Require explicit email/password login after confirming in this staged flow.
      await authService.logout()
      if (disposed || (readSession() && readSession()?.user.id !== current.user.id)) throw new Error('Account changed')
      clearRecoveryMarker()
      applySession(null)
    }, 'Could not complete email confirmation. Try logging in or request another email.')
  }

  function requestPasswordReset(email: string) {
    return run(async () => {
      if (session.value || Date.now() < resetCooldownUntil.value) throw new Error('Reset unavailable')
      resetCooldownUntil.value = Date.now() + 60_000
      // Same response for accepted and rejected provider requests to avoid account enumeration.
      try { await authService.requestPasswordReset(email) } catch { /* neutral response */ }
    }, 'Could not request reset. Please try again later.')
  }

  function beginPasswordRecovery(code: string) {
    return run(async () => {
      if (session.value) throw new Error('Sign out before recovery')
      const started = revision
      // Persist a non-secret lock before the SDK can persist a recovery session.
      markRecovery()
      recoveryPending.value = true
      try {
        const result = await authService.exchangeConfirmationCode(code)
        if (!disposed && revision === started) applySession(result)
        const current = readSession()
        if (!result || !current || result.user.id !== current.user.id ||
            !current.user.email_confirmed_at || !current.expires_at ||
            current.expires_at <= Date.now() / 1000) throw new Error('Invalid recovery session')
        recoveryPending.value = true
        recoveryUserId = current.user.id
        recoveryDeadline = Date.now() + RECOVERY_WINDOW_MS
        recoveryReady.value = true
      } catch (cause) {
        if (!readSession()) { clearRecoveryMarker(); recoveryPending.value = false }
        throw cause
      }
    }, 'Could not open reset link. Request a new link and try again.')
  }

  function finishPasswordRecovery(password: string, confirmation: string) {
    return run(async () => {
      const current = readSession()
      if (!recoveryReady.value || !recoveryPending.value || !current ||
          current.user.id !== recoveryUserId || Date.now() >= recoveryDeadline ||
          !current.expires_at || current.expires_at <= Date.now() / 1000 ||
          validateNewPassword(password, confirmation)) throw new Error('Invalid recovery')
      const owner = current.user.id
      await authService.updatePassword(password)
      // Do not permit another password change after a successful update, even if logout fails.
      recoveryReady.value = false
      if (disposed || readSession()?.user.id !== owner) throw new Error('Account changed')
      await authService.logout()
      if (disposed || (readSession() && readSession()?.user.id !== owner)) throw new Error('Account changed')
      clearRecoveryMarker()
      applySession(null)
    }, 'Could not finish password reset. Try again or request a new link.')
  }

  async function deleteAccount(password: string, confirmation: string) {
    if (confirmation !== 'DELETE' || !password || !canAccessCore() || navigator.onLine === false) throw new Error('Deletion unavailable')
    const owner = session.value!.user.id
    accountManaging.value = true
    try {
      return await run(async () => {
        const current = readSession()
        if (!current || current.user.id !== owner || !eligibleSession(current, recoveryPending.value || hasRecoveryMarker())) throw new Error('Account changed')
        await authService.deleteAccount(current.access_token, password)
        deletedIds.add(owner)
        const marked = markDeletedAccount(owner)
        const cleaned = removeAccountDemoData(owner)
        // Do not sign out a different account that arrived during deletion.
        if (!disposed && readSession()?.user.id === owner) {
          try { await authService.logout() } catch { /* server deletion already succeeded */ }
          if (readSession()?.user.id === owner) applySession(null)
        }
        return { localCleanupComplete: marked && cleaned }
      }, 'Could not delete account. Check your password or try again later.')
    } finally { accountManaging.value = false }
  }

  async function logout() {
    if (busy.value) throw new Error('Authentication is busy.')
    accountManaging.value = true
    try { return await run(async () => {
      const owner = readSession()?.user.id
      let localOnly = !isOnline()
      try { await authService.logout() }
      catch (cause) {
        // SDK local signout clears storage before best-effort server revocation.
        // Only treat an observed signed-out event as local success.
        if (!owner || readSession() || status.value !== 'signed-out') throw cause
        localOnly = true
      }
      if (!disposed && (!readSession() || readSession()?.user.id === owner)) {
        clearRecoveryMarker()
        applySession(null)
      }
      return { localOnly }
    }, 'Could not log out. Please try again.', false) } finally { accountManaging.value = false }
  }

  onScopeDispose(() => {
    disposed = true
    clearInterval(timer)
    unsubscribe?.()
    unsubscribe = undefined
    session.value = null
    recoveryPending.value = false
  })

  return { status, session, user, hasSession, busy, error, recoveryPending, coreAllowed, canAccessCore, sessionChecking, reconcileSession, reconnectSession,
    initialize, login, register, logout, resendConfirmation, exchangeConfirmationCode, verificationCooldownUntil, resetCooldownUntil,
    recoveryReady, requestPasswordReset, beginPasswordRecovery, finishPasswordRecovery, deleteAccount, accountManaging, startGoogleSignIn, completeGoogleSignIn }
})
