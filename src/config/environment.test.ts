import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { resolveEnvironment } from './environmentPolicy'

const gps = vi.hoisted(() => vi.fn(async () => ({
  coords: { latitude: 14.6, longitude: 121.1, accuracy: 12 },
  timestamp: Date.now(),
})))
vi.mock('@capacitor/geolocation', () => ({ Geolocation: { getCurrentPosition: gps } }))

describe('environment policy', () => {
  it('allows tools only in development', () => {
    expect(resolveEnvironment(true)).toEqual({
      mode: 'development', dataSource: 'mock', allowDevTools: true,
    })
    expect(resolveEnvironment(true, 'demo', 'mock').allowDevTools).toBe(false)
    expect(resolveEnvironment(false, 'demo', 'mock').allowDevTools).toBe(false)
  })

  it('rejects development on a release build', () => {
    expect(() => resolveEnvironment(false, 'development', 'mock')).toThrow(/not allowed/)
  })

  it('rejects an unlabeled or mock-backed production release', () => {
    expect(() => resolveEnvironment(false)).toThrow(/real backend/)
    expect(() => resolveEnvironment(false, 'production', 'mock')).toThrow(/real backend/)
  })

  it('rejects unimplemented or invalid settings', () => {
    expect(resolveEnvironment(true, 'development', 'supabase')).toEqual({
      mode: 'development', dataSource: 'supabase', allowDevTools: false,
    })
    // Hosted shared-data test release: no developer tools, mock GPS or bypass.
    expect(resolveEnvironment(false, 'demo', 'supabase')).toEqual({
      mode: 'demo', dataSource: 'supabase', allowDevTools: false,
    })
    expect(() => resolveEnvironment(false, 'production', 'supabase')).toThrow(/real backend/)
    expect(() => resolveEnvironment(true, 'demo', 'supabase')).toThrow(/not enabled/)
    expect(() => resolveEnvironment(false, 'demo', 'invalid')).toThrow(/not implemented/)
    expect(() => resolveEnvironment(true, 'typo', 'mock')).toThrow(/Invalid VITE_APP_MODE/)
  })
})

describe('environment safeguards', () => {
  beforeEach(() => {
    vi.resetModules()
    localStorage.clear()
    gps.mockClear()
  })
  afterEach(() => {
    vi.unstubAllEnvs()
    localStorage.clear()
  })

  function setMode(dev: boolean, mode: 'development' | 'demo') {
    vi.stubEnv('DEV', dev)
    vi.stubEnv('VITE_APP_MODE', mode)
    vi.stubEnv('VITE_DATA_SOURCE', 'mock')
  }

  async function settings() {
    const { createPinia, setActivePinia } = await import('pinia')
    setActivePinia(createPinia())
    return (await import('@/stores/settings')).useSettingsStore()
  }

  it('preserves development defaults, switches, saved preferences and mock location', async () => {
    setMode(true, 'development')
    const store = await settings()
    const { mockConfig } = await import('@/repositories/mock/config')
    const { getCurrentPosition, MOCK_ORIGIN } = await import('@/services/location')
    const { nextTick } = await import('vue')
    expect(store.useMockLocation).toBe(true)
    expect(store.bypassProximity).toBe(true)
    expect(await getCurrentPosition(store.useMockLocation)).toMatchObject({ position: MOCK_ORIGIN, accuracyM: 0, isMock: true })
    expect(gps).not.toHaveBeenCalled()

    store.useMockLocation = false
    store.bypassProximity = false
    expect(mockConfig.bypassProximity).toBe(false)
    await nextTick()
    expect(localStorage.getItem('taevago.useMockLocation')).toBe('false')
    expect(localStorage.getItem('taevago.bypassProximity')).toBe('false')
    expect(await getCurrentPosition(store.useMockLocation)).toMatchObject({ position: { lat: 14.6, lng: 121.1 }, accuracyM: 12, isMock: false })
    expect(gps).toHaveBeenCalledOnce()
    const again = await settings()
    expect(again.useMockLocation).toBe(false)
    expect(again.bypassProximity).toBe(false)
  })

  it.each([true, false])('ignores stale developer flags in demo (DEV=%s)', async (dev) => {
    setMode(dev, 'demo')
    localStorage.setItem('taevago.useMockLocation', 'true')
    localStorage.setItem('taevago.bypassProximity', 'true')
    const store = await settings()
    const { mockConfig } = await import('@/repositories/mock/config')
    expect(store.useMockLocation).toBe(false)
    expect(store.bypassProximity).toBe(false)

    store.useMockLocation = true
    store.bypassProximity = true
    mockConfig.bypassProximity = true
    expect(store.useMockLocation).toBe(false)
    expect(store.bypassProximity).toBe(false)
    expect(mockConfig.bypassProximity).toBe(false)
    expect(localStorage.getItem('taevago.useMockLocation')).toBe('true')
    expect(localStorage.getItem('taevago.bypassProximity')).toBe('true')

    const { getCurrentPosition, MOCK_ORIGIN } = await import('@/services/location')
    expect(await getCurrentPosition(true)).toMatchObject({ position: { lat: 14.6, lng: 121.1 }, accuracyM: 12, isMock: false })
    expect(gps).toHaveBeenCalledOnce()
    const { assertNear } = await import('@/repositories/mock/MockPlaceRepository')
    expect(() => assertNear({ lat: 14.6, lng: 121.1 }, MOCK_ORIGIN)).toThrow()
    const { assertContributionProximity } = await import('@/services/contributionPin')
    expect(() => assertContributionProximity({ lat: 14.6, lng: 121.1 }, MOCK_ORIGIN, true)).toThrow()
  })

  it('shared development preview ignores saved mock location, proximity bypass and reset', async () => {
    setMode(true, 'development')
    vi.stubEnv('VITE_DATA_SOURCE', 'supabase')
    localStorage.setItem('taevago.useMockLocation', 'true')
    localStorage.setItem('taevago.bypassProximity', 'true')
    const store = await settings()
    const { resetMockData } = await import('@/repositories')
    expect(store.useMockLocation).toBe(false)
    expect(store.bypassProximity).toBe(false)
    expect(resetMockData()).toBe(false)
  })

  it.each(['development', 'demo'] as const)('isolates stored data and guards reset in %s', async (mode) => {
    setMode(mode === 'development', mode)
    const { resetMockData } = await import('@/repositories')
    const { getDb, saveDb } = await import('@/repositories/mock/db')
    const key = mode === 'development' ? 'taevago.mock.v1' : 'taevago.demo.v1'
    const otherKey = mode === 'development' ? 'taevago.demo.v1' : 'taevago.mock.v1'
    localStorage.setItem(otherKey, 'untouched')
    const db = getDb()
    db.me.displayName = 'Edited name'
    saveDb()
    expect(JSON.parse(localStorage.getItem(key)!).me.displayName).toBe('Edited name')
    expect(resetMockData()).toBe(mode === 'development')
    expect(getDb().me.displayName).toBe(mode === 'development' ? 'Taevago User' : 'Edited name')
    expect(localStorage.getItem(otherKey)).toBe('untouched')
  })
})
