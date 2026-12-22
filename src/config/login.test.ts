import { describe, expect, it } from 'vitest'
import { validateLogin } from './login'
describe('login validation', () => {
  it('accepts a valid email and existing password without imposing signup policy', () => {
    expect(validateLogin({ email: ' a@example.com ', password: ' short ' })).toEqual({})
  })
  it('rejects an invalid email', () => expect(validateLogin({ email: 'bad', password: 'x' }).email).toBeTruthy())
  it('rejects an empty password', () => expect(validateLogin({ email: 'a@example.com', password: '' }).password).toBeTruthy())
})
