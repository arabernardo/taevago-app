import { describe, expect, it } from 'vitest'
import { validateRegistration } from './registration'
const valid = { displayName: ' Alice ', email: ' alice@example.com ', password: 'Taevago1!', confirmation: 'Taevago1!', acknowledged: true }
describe('registration validation', () => {
  it('accepts valid fields', () => expect(validateRegistration(valid)).toEqual({}))
  it.each(['', '   ', 'a'.repeat(81)])('rejects invalid name %s', displayName => expect(validateRegistration({ ...valid, displayName }).displayName).toBeTruthy())
  it('rejects invalid email', () => expect(validateRegistration({ ...valid, email: 'bad' }).email).toBeTruthy())
  it.each(['short', '        ', 'taevago1!', 'TAEVAGO1!', 'Taevago!!', 'Taevago12', 'Taevago1 ', 'Taevago1😀'])('rejects invalid password %s', password => expect(validateRegistration({ ...valid, password }).password).toBeTruthy())
  it('requires exact password confirmation', () => expect(validateRegistration({ ...valid, confirmation: 'Taevago1! ' }).confirmation).toBeTruthy())
  it('requires preview acknowledgement', () => expect(validateRegistration({ ...valid, acknowledged: false }).acknowledged).toBeTruthy())
})
