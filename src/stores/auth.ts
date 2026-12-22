import { defineStore } from 'pinia'
import { computed, onScopeDispose, ref, shallowRef } from 'vue'
import type { Session } from '@supabase/supabase-js'
import { authService } from '@/services/auth'
import type { AuthStatus, RegistrationInput } from '@/types/auth'

export const useAuthStore = defineStore('auth', () => {
  const status = ref<AuthStatus>('idle')
  const session = shallowRef<Session | null>(null)
  const busy = ref(false)
  const error = ref('')
  const recoveryPending = ref(false)
  const verificationCooldownUntil = ref(0)
  const user = computed(() => session.value?.user ?? null)
  // A local session is UI state, not proof of server authorization.
  // B5A.10/11/15 will enforce verification, expiry and offline route policy.
  const hasSession = computed(() => status.value === 'signed-in' && !!session.value)
  let unsubscribe: (() => void) | undefined
  let initialization: Promise<void> | undefined
  let revision = 0
  let disposed = false

  // Read fresh state after async SDK operations; auth events may change the ref.
  function readSession(): Session | null {
    return session.value
  }

  function applySession(value: Session | null) {
    session.value = value
    status.value = value ? 'signed-in' : 'signed-out'
    if (!value) recoveryPending.value = false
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
          if (event === 'PASSWORD_RECOVERY') recoveryPending.value = true
          applySession(value)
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

  async function run<T>(operation: () => Promise<T>, message: string): Promise<T> {
    if (disposed || busy.value) throw new Error('Authentication is unavailable or busy.')
    busy.value = true
    error.value = ''
    try {
      await initialize()
      if (disposed || status.value === 'error') throw new Error('Authentication unavailable')
      return await operation()
    } catch {
      if (!disposed) error.value = message
      // Do not expose raw provider errors, credentials or tokens to UI.
      throw new Error(message)
    } finally {
      if (!disposed) busy.value = false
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
      if (!disposed) applySession(null)
    }, 'Could not complete email confirmation. Try logging in or request another email.')
  }

  function logout() {
    return run(async () => {
      await authService.logout()
      if (!disposed) applySession(null)
    }, 'Could not log out. Please try again.')
  }

  onScopeDispose(() => {
    disposed = true
    unsubscribe?.()
    unsubscribe = undefined
    session.value = null
    recoveryPending.value = false
  })

  return { status, session, user, hasSession, busy, error, recoveryPending,
    initialize, login, register, logout, resendConfirmation, exchangeConfirmationCode, verificationCooldownUntil }
})
