// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { effectScope, type EffectScope } from 'vue'
import { androidBackAction, useAndroidBack, useAndroidPageBack } from './useAndroidBack'

const { platform, route, router, minimize, addListener, remove, handlers } = vi.hoisted(() => ({
  platform: vi.fn(() => 'android'),
  route: { path: '/tabs/explore' },
  router: { canGoBack: vi.fn(() => true), back: vi.fn(), replace: vi.fn() },
  minimize: vi.fn(async () => {}),
  addListener: vi.fn(),
  remove: vi.fn(async () => {}),
  handlers: new Map<number, (next: () => void) => void | Promise<void>>(),
}))
vi.mock('@capacitor/core', () => ({ Capacitor: { getPlatform: platform } }))
vi.mock('@capacitor/app', () => ({ App: { minimizeApp: minimize, addListener } }))
vi.mock('vue-router', () => ({ useRoute: () => route }))
vi.mock('@ionic/vue', () => ({
  useIonRouter: () => router,
  useBackButton: (priority: number, handler: (next: () => void) => void) => {
    handlers.set(priority, handler)
    return { unregister: () => handlers.delete(priority) }
  },
}))

describe('Android Back policy', () => {
  it.each([
    ['/tabs/explore', 'minimize'],
    ['/tabs/add', { replace: '/tabs/explore' }],
    ['/tabs/profile', { replace: '/tabs/explore' }],
    ['/settings', { replace: '/tabs/profile' }],
    ['/place/abc', 'history'],
    ['/emergency', 'history'],
    ['/welcome', 'minimize'],
    ['/login', { replace: '/welcome' }],
    ['/register', { replace: '/welcome' }],
    ['/forgot-password', { replace: '/login' }],
    ['/verify-email', { replace: '/login' }],
    ['/reset-password', { replace: '/login' }],
    ['/auth/google-callback', { replace: '/login' }],
    ['/auth/callback', { replace: '/login' }],
  ])('handles %s predictably', (path, expected) => {
    expect(androidBackAction(path as string, true, false, false, true)).toEqual(expected)
  })
  it('uses Explore as the safe fallback from a directly opened detail or emergency screen', () => {
    expect(androidBackAction('/place/abc', true, false, false, false)).toEqual({ replace: '/tabs/explore' })
    expect(androidBackAction('/emergency', true, false, false, false)).toEqual({ replace: '/tabs/explore' })
  })
  it('does not interrupt an authentication operation or bypass password recovery', () => {
    expect(androidBackAction('/auth/google-callback', false, true, false, true)).toBe('stay')
    expect(androidBackAction('/reset-password', false, false, true, true)).toBe('minimize')
    expect(androidBackAction('/tabs/explore', false, false, false, true)).toEqual({ replace: '/login' })
  })
})

describe('Android Back registration', () => {
  let scope: EffectScope
  const auth = { coreAllowed: true, busy: false, recoveryPending: false }
  beforeEach(() => {
    vi.clearAllMocks()
    handlers.clear()
    platform.mockReturnValue('android')
    route.path = '/tabs/explore'
    addListener.mockResolvedValue({ remove })
    router.canGoBack.mockReturnValue(true)
    scope = effectScope()
  })
  afterEach(() => scope.stop())

  it('enables native event forwarding once without navigating twice, then cleans up', async () => {
    scope.run(() => useAndroidBack(auth))
    expect(addListener).toHaveBeenCalledOnce()
    expect(addListener).toHaveBeenCalledWith('backButton', expect.any(Function))
    addListener.mock.calls[0][1]()
    expect(minimize).not.toHaveBeenCalled()
    await handlers.get(10)!(vi.fn())
    expect(minimize).toHaveBeenCalledOnce()
    scope.stop()
    await Promise.resolve()
    expect(remove).toHaveBeenCalledOnce()
    expect(handlers.size).toBe(0)
  })
  it('leaves web and iOS navigation alone', () => {
    for (const value of ['web', 'ios']) {
      platform.mockReturnValue(value)
      scope.run(() => {
        useAndroidBack(auth)
        useAndroidPageBack('/tabs/add', vi.fn())
      })
    }
    expect(handlers.size).toBe(0)
    expect(addListener).not.toHaveBeenCalled()
  })
  it('lets higher-priority Ionic overlays and active page actions consume Back first', async () => {
    route.path = '/tabs/add'
    const cancelPicker = vi.fn(() => true)
    scope.run(() => {
      useAndroidBack(auth)
      useAndroidPageBack('/tabs/add', cancelPicker)
    })
    const dismiss = vi.fn()
    handlers.set(100, dismiss)
    const dispatch = async () => {
      const ordered = [...handlers].sort(([a], [b]) => b - a)
      const next = (): void => { void ordered.shift()?.[1](next) }
      next()
    }
    await dispatch()
    expect(dismiss).toHaveBeenCalledOnce()
    expect(cancelPicker).not.toHaveBeenCalled()
    handlers.delete(100)
    await dispatch()
    expect(cancelPicker).toHaveBeenCalledOnce()
    expect(router.replace).not.toHaveBeenCalled()
    cancelPicker.mockReturnValue(false)
    await dispatch()
    expect(router.replace).toHaveBeenCalledWith('/tabs/explore')
    route.path = '/settings'
    await dispatch()
    expect(cancelPicker).toHaveBeenCalledTimes(2)
    expect(router.replace).toHaveBeenCalledWith('/tabs/profile')
  })
  it('uses Ionic history only for a child screen with navigation history', async () => {
    route.path = '/place/abc'
    scope.run(() => useAndroidBack(auth))
    await handlers.get(10)!(vi.fn())
    expect(router.back).toHaveBeenCalledOnce()
    router.canGoBack.mockReturnValue(false)
    await handlers.get(10)!(vi.fn())
    expect(router.replace).toHaveBeenCalledWith('/tabs/explore')
  })
})
