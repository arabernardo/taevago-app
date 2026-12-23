import type { Session } from '@supabase/supabase-js'

export function eligibleSession(session: Session | null, recovery: boolean, now = Date.now()): boolean {
  return typeof session?.user?.id === 'string' && !!session.user.id && !!session.user.email_confirmed_at && !recovery &&
    typeof session.expires_at === 'number' && Number.isFinite(session.expires_at) &&
    session.expires_at > now / 1000
}

/** Only known internal destinations; discard query/hash and reject encoded separators. */
export function safeReturnPath(value: unknown): string {
  if (typeof value !== 'string') return '/tabs/explore'
  const path = value.split(/[?#]/, 1)[0]
  return /^\/tabs\/(?:explore|add|profile)\/?$/.test(path) ||
    /^\/(?:emergency|settings)\/?$/.test(path) || /^\/place\/[A-Za-z0-9_-]+\/?$/.test(path)
    ? path : '/tabs/explore'
}
