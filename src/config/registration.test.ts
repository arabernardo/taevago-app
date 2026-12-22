import { describe, expect, it } from 'vitest'
import { validateRegistration } from './registration'
const valid = { displayName: ' Alice ', email: ' alice@example.com ', password: 'password123', confirmation: 'password123', acknowledged: true }
describe('registration validation', () => {
  it('accepts valid fields', () => expect(validateRegistration(valid)).toEqual({}))
  it.each(['', '   ', 'a'.repeat(81)])('rejects invalid name %s', displayName => expect(validateRegistration({ ...valid, displayName }).displayName).toBeTruthy())
  it('rejects invalid email', () => expect(validateRegistration({ ...valid, email: 'bad' }).email).toBeTruthy())
  it.each(['short', '        '])('rejects invalid password %s', password => expect(validateRegistration({ ...valid, password }).password).toBeTruthy())
  it('requires exact password confirmation', () => expect(validateRegistration({ ...valid, confirmation: 'password123 ' }).confirmation).toBeTruthy())
  it('requires preview acknowledgement', () => expect(validateRegistration({ ...valid, acknowledged: false }).acknowledged).toBeTruthy())
})
