import { describe, expect, it } from 'vitest'
import type { Session } from '@supabase/supabase-js'
import { eligibleSession, safeReturnPath } from './authAccess'
const session = { user: { id: 'a', email_confirmed_at: '2026-12-22' }, expires_at: 200 } as Session
describe('mandatory authentication policy', () => {
  it('allows only a confirmed active session', () => {
    expect(eligibleSession(session, false, 100000)).toBe(true)
    expect(eligibleSession(null, false, 100000)).toBe(false)
    expect(eligibleSession(session, true, 100000)).toBe(false)
    expect(eligibleSession(session, false, 200000)).toBe(false)
    expect(eligibleSession({ ...session, user: { ...session.user, email_confirmed_at: undefined } }, false, 100000)).toBe(false)
  })
  it.each([{}, { user: null }, { user: { id: 3, email_confirmed_at: 'yes' }, expires_at: 200 }])(
    'fails closed with malformed restored session (%j)', value =>
      expect(eligibleSession(value as unknown as Session, false, 100000)).toBe(false),
  )
  it.each(['/emergency','/place/p1','/tabs/profile','/tabs/add'])('allows known return %s', path => expect(safeReturnPath(path)).toBe(path))
  it.each(['https://evil.test','//evil.test','/place/%2F','/login','/tabs/unknown', ['/emergency'], null])('rejects unsafe return %s', path => expect(safeReturnPath(path)).toBe('/tabs/explore'))
})
