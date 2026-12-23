import { describe, expect, it } from 'vitest'
import { readConfirmationCode, remainingCooldown } from './verification'
const read = (suffix: string) => readConfirmationCode(new URL('https://example.test/auth/callback' + suffix))
describe('confirmation callback', () => {
  it('accepts one code without trusting redirect parameters', () => expect(read('?code=abc-123&next=https://elsewhere.test')).toBe('abc-123'))
  it.each(['', '?code=', '?code=a&code=b', '?code=a&error_code=otp_expired', '?code=a#access_token=x', '?access_token=x', '?code=a&refresh_token=x', '?code=a%20b', '?code=a&provider_token=x', '?code=a&provider_refresh_token=x', '?code=a&id_token=x'])('rejects %s', suffix => expect(read(suffix)).toBeNull())
  it('uses elapsed time rather than counting timer ticks', () => {
    expect(remainingCooldown(60000, 0)).toBe(60)
    expect(remainingCooldown(60000, 59001)).toBe(1)
    expect(remainingCooldown(60000, 60001)).toBe(0)
  })
})
