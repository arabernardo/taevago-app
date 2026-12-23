import { meetsPasswordRequirements, PASSWORD_REQUIREMENTS } from './passwordPolicy'

export function validateNewPassword(password: string, confirmation: string): string {
  if (!meetsPasswordRequirements(password)) return PASSWORD_REQUIREMENTS
  if (password !== confirmation) return 'Passwords must match.'
  return ''
}

// Recovery grants are intentionally memory-only; never persist passwords or codes.
export const RECOVERY_WINDOW_MS = 10 * 60_000
export const RECOVERY_MARKER = 'taevago.recovery.pending'
export function markRecovery(): void {
  localStorage.setItem(RECOVERY_MARKER, '1')
}
export function hasRecoveryMarker(): boolean {
  try { return localStorage.getItem(RECOVERY_MARKER) === '1' }
  catch { return true }
}
export function clearRecoveryMarker(): void {
  try { localStorage.removeItem(RECOVERY_MARKER) } catch { /* fail closed on next restore */ }
}
