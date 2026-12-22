import { afterEach, describe, expect, it } from 'vitest'
import { validateNewPassword, markRecovery, hasRecoveryMarker, clearRecoveryMarker } from './passwordRecovery'
afterEach(clearRecoveryMarker)
describe('password recovery policy', () => {
  it('accepts matching password', () => expect(validateNewPassword('password123', 'password123')).toBe(''))
  it.each(['short', '        '])('rejects invalid password %s', value => expect(validateNewPassword(value, value)).toBeTruthy())
  it('requires exact confirmation', () => expect(validateNewPassword('password123', 'password123 ')).toBeTruthy())
  it('stores only a recovery lock', () => { markRecovery(); expect(hasRecoveryMarker()).toBe(true); clearRecoveryMarker(); expect(hasRecoveryMarker()).toBe(false) })
})
