import { describe, expect, it, vi } from 'vitest'
import { createRouter, createMemoryHistory } from 'vue-router'
import { installAuthGuard } from './authGuard'
function setup(allowed = false) {
  const auth = { initialize: vi.fn(async () => {}), canAccessCore: () => allowed, status: 'signed-out', hasSession: allowed, recoveryPending: false }
  const component = { template: '<div />' }
  const router = createRouter({ history: createMemoryHistory(), routes: ['/', '/welcome', '/login', '/register', '/reset-password', '/auth/callback', '/auth/google-callback', '/verify-email', '/forgot-password', '/settings', '/tabs/explore', '/tabs/add', '/tabs/profile', '/emergency', '/place/:id'].map(path => ({ path, component })) })
  installAuthGuard(router, auth)
  return { auth, router }
}
describe('mandatory routes', () => {
  it('sends first launch to welcome', async () => { const {router} = setup(); await router.push('/'); expect(router.currentRoute.value.path).toBe('/welcome') })
  it.each(['/tabs/explore','/tabs/add','/tabs/profile','/emergency','/place/p1','/settings'])('blocks guest direct link %s', async path => { const {router} = setup(); await router.push(path); expect(router.currentRoute.value.path).toBe('/login'); expect(router.currentRoute.value.query.returnTo).toBe(path) })
  it('restores authenticated launch', async () => { const {router} = setup(true); await router.push('/'); expect(router.currentRoute.value.path).toBe('/tabs/explore') })
  it('does not allow recovery into core', async () => { const {router,auth} = setup(true); auth.recoveryPending = true; await router.push('/emergency'); expect(router.currentRoute.value.path).toBe('/login') })
  it('preserves callback codes', async () => { const {router} = setup(); await router.push('/auth/callback?code=test'); expect(router.currentRoute.value.query.code).toBe('test') })
  it.each(['/auth/google-callback', '/reset-password'])('keeps the callback reachable with recovery locked: %s', async path => {
    const { router, auth } = setup()
    auth.recoveryPending = true
    await router.push(path + '?code=test')
    expect(router.currentRoute.value.path).toBe(path)
    expect(router.currentRoute.value.query.code).toBe('test')
  })
  it('waits for initialization', async () => { const {router,auth} = setup(); let release!: () => void; auth.initialize.mockImplementationOnce(() => new Promise<void>(resolve => {release = resolve})); const pending = router.push('/emergency'); await vi.waitFor(() => expect(auth.initialize).toHaveBeenCalled()); expect(router.currentRoute.value.path).toBe('/'); release(); await pending; expect(router.currentRoute.value.path).toBe('/login') })
  it('rejects an external return destination', async () => { const {router} = setup(true); await router.push('/login?returnTo=https://evil.test'); expect(router.currentRoute.value.path).toBe('/tabs/explore') })
})
