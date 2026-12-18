import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createApp, ref, type App } from 'vue'
import { createPinia, disposePinia, type Pinia } from 'pinia'
import { QueryClient, VueQueryPlugin } from '@tanstack/vue-query'
import { useEmergencyCandidates, usePlace } from './queries'
import { useLocationStore } from '@/stores/location'
import { useSettingsStore } from '@/stores/settings'
import { mockConfig } from '@/repositories/mock/config'
import { resetDb } from '@/repositories/mock/db'
import { placeRepo } from '@/repositories'

const gps = vi.hoisted(() => vi.fn())
vi.mock('@capacitor/geolocation', () => ({ Geolocation: { getCurrentPosition: gps } }))

let app: App
let pinia: Pinia
let client: QueryClient
let element: HTMLElement

function mountQueries<T>(setup: () => T): T {
  let result!: T
  app = createApp({ setup() { result = setup(); return () => null } })
  app.use(pinia)
  app.use(VueQueryPlugin, { queryClient: client })
  app.mount(element)
  return result
}

beforeEach(() => {
  gps.mockReset()
  gps.mockRejectedValue({ code: 1 })
  localStorage.clear()
  resetDb()
  mockConfig.delayMs = 0
  pinia = createPinia()
  client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } })
  element = document.createElement('div')
  document.body.appendChild(element)
})

afterEach(() => {
  app?.unmount()
  client.clear()
  disposePinia(pinia)
  element.remove()
  vi.restoreAllMocks()
})

describe('GPS-aware queries', () => {
  it('keeps restroom details loaded when GPS is denied or refreshed', async () => {
    const read = vi.spyOn(placeRepo, 'getById')
    const { loc, detail } = mountQueries(() => {
      useSettingsStore().useMockLocation = false
      return { loc: useLocationStore(), detail: usePlace(ref('p1')) }
    })
    await vi.waitFor(() => expect(detail.data.value?.id).toBe('p1'))
    expect(detail.data.value?.distanceM).toBeNull()
    await loc.refresh()
    expect(loc.error).toMatch(/permission was denied/)
    expect(detail.data.value?.id).toBe('p1')
    expect(read).toHaveBeenCalledTimes(1)
  })

  it('does not search emergency candidates without an accurate fresh fix', async () => {
    const read = vi.spyOn(placeRepo, 'getNearby')
    const { loc, emergency } = mountQueries(() => {
      useSettingsStore().useMockLocation = false
      return { loc: useLocationStore(), emergency: useEmergencyCandidates() }
    })
    await loc.refresh()
    expect(read).not.toHaveBeenCalled()
    gps.mockResolvedValueOnce({ coords: { latitude: 14.5547, longitude: 121.0244, accuracy: 300 }, timestamp: Date.now() })
    await loc.refresh()
    expect(read).not.toHaveBeenCalled()
    gps.mockResolvedValueOnce({ coords: { latitude: 14.5547, longitude: 121.0244, accuracy: 15 }, timestamp: Date.now() })
    await loc.refresh()
    await vi.waitFor(() => expect(emergency.isSuccess.value).toBe(true))
    expect(read).toHaveBeenCalledTimes(1)
    expect(read.mock.calls[0][0].origin).toEqual({ lat: 14.5547, lng: 121.0244 })
  })
})
