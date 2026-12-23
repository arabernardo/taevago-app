import { describe, expect, it } from 'vitest'
import { canOfferAppUpdate } from './updatePolicy'

const safe = { path: '/tabs/explore', coreAllowed: true, authBusy: false, sessionChecking: false, hasBlockers: false, pendingMutations: 0 }

describe('PWA update eligibility during authentication', () => {
  it('allows a settled user on Explore', () => expect(canOfferAppUpdate(safe)).toBe(true))
  it.each(['/welcome', '/login', '/register', '/forgot-password', '/reset-password',
    '/verify-email', '/auth/callback', '/auth/google-callback', '/AUTH/GOOGLE-CALLBACK/',
    '/emergency', '/tabs/add', '/TABS/ADD/'])('blocks updates on %s', path =>
    expect(canOfferAppUpdate({ ...safe, path })).toBe(false))
  it.each([{ coreAllowed: false }, { authBusy: true }, { sessionChecking: true }, { hasBlockers: true }, { pendingMutations: 1 }])(
    'blocks when unsafe (%j)', override =>
      expect(canOfferAppUpdate({ ...safe, ...override })).toBe(false),
  )
})
