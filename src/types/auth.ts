import type { Session, AuthChangeEvent } from '@supabase/supabase-js'

export type AuthStatus = 'idle' | 'loading' | 'signed-out' | 'signed-in' | 'error'
export type RegistrationInput = { email: string; password: string; displayName: string }
export type RegistrationResult = { needsEmailVerification: boolean }
export type AuthListener = (event: AuthChangeEvent, session: Session | null) => void
