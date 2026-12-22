import { afterEach, describe, expect, it } from 'vitest'
import { rememberGoogleAttempt, takeGoogleAttempt, clearGoogleAttempt } from './googleAuth'
afterEach(clearGoogleAttempt)
describe('Google sign-in attempt', () => {
  it('consumes a valid internal destination once', () => {
    rememberGoogleAttempt('/emergency', 1000)
    expect(takeGoogleAttempt(2000)).toBe('/emergency')
    expect(takeGoogleAttempt(2000)).toBeNull()
  })
  it('rejects expired attempts', () => {
    rememberGoogleAttempt('/tabs/profile', 1000)
    expect(takeGoogleAttempt(700000)).toBeNull()
  })
  it('sanitizes external destinations', () => {
    rememberGoogleAttempt('https://evil.test', 1000)
    expect(takeGoogleAttempt(2000)).toBe('/tabs/explore')
  })
  it('rejects missing or corrupt state', () => {
    expect(takeGoogleAttempt()).toBeNull()
    sessionStorage.setItem('taevago.google.pending', 'broken')
    expect(takeGoogleAttempt()).toBeNull()
  })
})
