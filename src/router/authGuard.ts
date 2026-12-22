import type { Router } from 'vue-router'
import { isAuthPreviewRoute } from '@/config/authRoutes'
import { safeReturnPath } from '@/config/authAccess'

type AuthGate = {
  initialize(): Promise<void>
  canAccessCore(): boolean
  status: string
  hasSession: boolean
  recoveryPending: boolean
}

export function installAuthGuard(router: Router, auth: AuthGate) {
  return router.beforeEach(async to => {
    await auth.initialize()
    const path = to.path.toLowerCase().replace(/\/$/, '') || '/'
    // Never redirect callbacks before their single-use code is processed.
    if (path === '/auth/callback' || path === '/auth/google-callback' || path === '/reset-password') return true
    if (auth.recoveryPending) {
      if (path === '/login') return true
      return { path: '/login', replace: true }
    }
    const allowed = auth.canAccessCore()
    if (path === '/') {
      return { path: allowed ? '/tabs/explore' : auth.status === 'error' || auth.hasSession ? '/login' : '/welcome', replace: true }
    }
    if (isAuthPreviewRoute(path)) {
      if (allowed && ['/welcome', '/login', '/register'].includes(path)) {
        return { path: safeReturnPath(to.query.returnTo), replace: true }
      }
      return true
    }
    if (!allowed) return { path: '/login', query: { returnTo: safeReturnPath(to.path) }, replace: true }
    // Unknown routes are not a guest bypass and should not display an empty outlet.
    if (!to.matched.length) return { path: '/tabs/explore', replace: true }
    return true
  })
}
