import { safeReturnPath } from './authAccess'

const KEY = 'taevago.google.pending'
const MAX_AGE_MS = 10 * 60_000
export function rememberGoogleAttempt(destination: unknown, now = Date.now()) {
  sessionStorage.setItem(KEY, JSON.stringify({ destination: safeReturnPath(destination), createdAt: now }))
}
export function clearGoogleAttempt() {
  try { sessionStorage.removeItem(KEY) } catch { /* no credentials stored */ }
}
export function takeGoogleAttempt(now = Date.now()): string | null {
  try {
    const raw = sessionStorage.getItem(KEY)
    clearGoogleAttempt()
    if (!raw) return null
    const attempt = JSON.parse(raw)
    if (typeof attempt.createdAt !== 'number' || !Number.isFinite(attempt.createdAt) ||
        attempt.createdAt > now || now - attempt.createdAt > MAX_AGE_MS) return null
    return safeReturnPath(attempt.destination)
  } catch { return null }
}
