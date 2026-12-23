import { afterEach, describe, expect, it } from 'vitest'
import { validateNewPassword, markRecovery, hasRecoveryMarker, clearRecoveryMarker } from './passwordRecovery'
afterEach(clearRecoveryMarker)
describe('password recovery policy', () => {
  it('accepts matching password', () => expect(validateNewPassword('Taevago1!', 'Taevago1!')).toBe(''))
  it.each(['short', '        ', 'taevago1!', 'TAEVAGO1!', 'Taevago!!', 'Taevago12'])('rejects invalid password %s', value => expect(validateNewPassword(value, value)).toBeTruthy())
  it('requires exact confirmation', () => expect(validateNewPassword('Taevago1!', 'Taevago1! ')).toBeTruthy())
  it('stores only a recovery lock', () => { markRecovery(); expect(hasRecoveryMarker()).toBe(true); clearRecoveryMarker(); expect(hasRecoveryMarker()).toBe(false) })
})
