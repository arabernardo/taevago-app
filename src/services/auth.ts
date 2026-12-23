import { getSupabaseClient } from './supabase'
import { meetsPasswordRequirements, PASSWORD_REQUIREMENTS } from '@/config/passwordPolicy'
import { resolveSupabaseConfig } from '@/config/supabaseConfig'
import type { AuthListener, RegistrationInput, RegistrationResult } from '@/types/auth'

function callbackUrl() {
  // Web/PWA only for now. Native redirects will be integrated in Phase C.
  return new URL('/auth/callback', window.location.origin).href
}

export const authService = {
  async restoreSession() {
    const { data, error } = await getSupabaseClient().auth.getSession()
    if (error) throw error
    return data.session
  },
  // On reconnect, ask the provider for a fresh session using the SDK-owned token.
  async refreshSession() {
    const { data, error } = await getSupabaseClient().auth.refreshSession()
    if (error) throw error
    return data.session
  },
  subscribe(listener: AuthListener) {
    const { data } = getSupabaseClient().auth.onAuthStateChange(listener)
    return () => data.subscription.unsubscribe()
  },
  async login(email: string, password: string) {
    const { data, error } = await getSupabaseClient().auth.signInWithPassword({
      email: email.trim(), password,
    })
    if (error) throw error
    return data.session
  },
  async register(input: RegistrationInput): Promise<RegistrationResult> {
    if (!meetsPasswordRequirements(input.password)) throw new Error(PASSWORD_REQUIREMENTS)
    const displayName = input.displayName.trim()
    if (!displayName || Array.from(displayName).length > 80) throw new Error('Invalid display name')
    const { data, error } = await getSupabaseClient().auth.signUp({
      email: input.email.trim(), password: input.password,
      options: { data: { display_name: displayName }, emailRedirectTo: callbackUrl() },
    })
    if (error) throw error
    return { needsEmailVerification: !data.session }
  },
  async googleSignIn() {
    const { data, error } = await getSupabaseClient().auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: new URL('/auth/google-callback', window.location.origin).href,
        skipBrowserRedirect: true,
        queryParams: { prompt: 'select_account' },
      },
    })
    if (error || !data.url) throw new Error('Google sign-in unavailable')
    const url = new URL(data.url)
    const config = resolveSupabaseConfig(import.meta.env.VITE_SUPABASE_URL, import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY)
    if (url.protocol !== 'https:' || url.origin !== config.url || url.username || url.password || url.hash ||
        url.pathname !== '/auth/v1/authorize') throw new Error('Invalid authorization destination')
    return url.href
  },
  async resendConfirmation(email: string) {
    const { error } = await getSupabaseClient().auth.resend({
      type: 'signup', email: email.trim(),
      options: { emailRedirectTo: callbackUrl() },
    })
    if (error) throw error
  },
  async exchangeConfirmationCode(code: string) {
    const { data, error } = await getSupabaseClient().auth.exchangeCodeForSession(code)
    if (error) throw error
    return data.session
  },
  async requestPasswordReset(email: string) {
    const { error } = await getSupabaseClient().auth.resetPasswordForEmail(email.trim(), {
      redirectTo: new URL('/reset-password', window.location.origin).href,
    })
    if (error) throw error
  },
  async updatePassword(password: string) {
    if (!meetsPasswordRequirements(password)) throw new Error(PASSWORD_REQUIREMENTS)
    const { error } = await getSupabaseClient().auth.updateUser({ password })
    if (error) throw error
  },
  async deleteAccount(accessToken: string, password: string) {
    const { data, error } = await getSupabaseClient().functions.invoke('delete-account', {
      headers: { Authorization: 'Bearer ' + accessToken },
      body: { password, confirmation: 'DELETE' },
    })
    if (error || data?.deleted !== true) throw new Error('Account deletion failed')
  },
  async logout() {
    const { error } = await getSupabaseClient().auth.signOut({ scope: 'local' })
    if (error) throw error
  },
}
