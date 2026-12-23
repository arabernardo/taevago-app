import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createApp, ref, type App } from 'vue'
import { createPinia, disposePinia, type Pinia } from 'pinia'
import { onlineManager, QueryClient, VueQueryPlugin, useMutation } from '@tanstack/vue-query'
import { useDuplicateCheck, useEmergencyCandidates, useMe, useNearbyPlaces, usePlace, useReviews } from './queries'
import { queryDefaultsFor } from '@/config/queryDefaults'
import { appEnvironment } from '@/config/environment'
import { useFiltersStore } from '@/stores/filters'
import { useLocationStore } from '@/stores/location'
import { useSettingsStore } from '@/stores/settings'
import { mockConfig } from '@/repositories/mock/config'
import { resetDb } from '@/repositories/mock/db'
import { placeRepo } from '@/repositories'
import { matchesDuplicateCheck } from '@/services/contributionPin'
import type { PlaceView } from '@/types'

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
  const defaults = queryDefaultsFor(appEnvironment.dataSource)
  client = new QueryClient({ defaultOptions: { ...defaults, queries: { ...defaults.queries, retry: false, gcTime: 0 } } })
  element = document.createElement('div')
  document.body.appendChild(element)
})

afterEach(() => {
  app?.unmount()
  client.clear()
  onlineManager.setOnline(true)
  disposePinia(pinia)
  element.remove()
  vi.restoreAllMocks()
  vi.useRealTimers()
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

  it('refreshes the scheduled-open filter when the Philippine minute changes, without a new GPS request', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-12-18T09:59:50+08:00'))
    gps.mockResolvedValue({ coords: { latitude: 14.5547, longitude: 121.0244, accuracy: 15 }, timestamp: Date.now() })
    const { loc, nearby } = mountQueries(() => {
      useSettingsStore().useMockLocation = false
      useFiltersStore().filters.openNow = true
      return { loc: useLocationStore(), nearby: useNearbyPlaces() }
    })
    await loc.refresh()
    await vi.waitFor(() => expect(nearby.isSuccess.value).toBe(true))
    expect(nearby.data.value?.some(p => p.id === 'p1')).toBe(false)
    const count = gps.mock.calls.length
    vi.setSystemTime(new Date('2026-12-18T10:00:00+08:00'))
    await vi.waitFor(() => expect(nearby.data.value?.some(p => p.id === 'p1')).toBe(true), { timeout: 3000 })
    expect(gps).toHaveBeenCalledTimes(count)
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
    expect(read.mock.calls[0][0].filters.openNow).toBe(false)
    expect(emergency.data.value?.origin).toEqual(loc.position)
    expect(emergency.data.value?.places.some(p => p.hours === null)).toBe(true)
  })
})

describe('Duplicate queries for the selected restroom', () => {
  it('uses the confirmed pin, not GPS, and ties the returned result to the exact name and pin', async () => {
    const read = vi.spyOn(placeRepo, 'findPossibleDuplicates').mockResolvedValue([])
    const pin = ref({ lat: 14.555, lng: 121.024 })
    const name = ref('  New restroom  ')
    const query = mountQueries(() => useDuplicateCheck(name, pin))
    await vi.waitFor(() => expect(query.isSuccess.value).toBe(true))
    expect(read).toHaveBeenLastCalledWith(pin.value, 'New restroom')
    expect(matchesDuplicateCheck(query.data.value, pin.value, name.value)).toBe(true)
    const original = query.data.value
    const other = { lat: 14.556, lng: 121.024 }
    pin.value = other
    expect(matchesDuplicateCheck(original, other, name.value)).toBe(false)
    await vi.waitFor(() => expect(query.data.value?.pin).toEqual(other))
    expect(read).toHaveBeenLastCalledWith(other, 'New restroom')
    name.value = 'Other restroom'
    expect(matchesDuplicateCheck(query.data.value, other, name.value)).toBe(false)
    await vi.waitFor(() => expect(query.data.value?.name).toBe('Other restroom'))
    expect(read).toHaveBeenLastCalledWith(other, 'Other restroom')
  })

  it('does not use a late result from a previous pin after the user confirms another pin', async () => {
    let resolveOld!: (places: PlaceView[]) => void
    const read = vi.spyOn(placeRepo, 'findPossibleDuplicates')
      .mockImplementationOnce(() => new Promise(yes => { resolveOld = yes }))
      .mockResolvedValue([])
    const pin = ref({ lat: 14.555, lng: 121.024 })
    const name = ref('New restroom')
    const query = mountQueries(() => useDuplicateCheck(name, pin))
    await vi.waitFor(() => expect(read).toHaveBeenCalledOnce())
    pin.value = { lat: 14.556, lng: 121.025 }
    await vi.waitFor(() => expect(query.data.value?.pin).toEqual(pin.value))
    resolveOld([])
    await Promise.resolve()
    expect(query.data.value?.pin).toEqual(pin.value)
    expect(matchesDuplicateCheck(query.data.value, pin.value, name.value)).toBe(true)
  })
})

describe('Local demo repositories without network connectivity', () => {
  it('loads nearby, emergency, detail and duplicate results offline, including filter changes', async () => {
    onlineManager.setOnline(false)
    const read = vi.spyOn(placeRepo, 'getNearby')
    gps.mockResolvedValue({ coords: { latitude: 14.5547, longitude: 121.0244, accuracy: 15 }, timestamp: Date.now() })
    const { loc, filters, nearby, emergency, detail, duplicates, me, reviews } = mountQueries(() => {
      useSettingsStore().useMockLocation = false
      const loc = useLocationStore()
      return { loc, filters: useFiltersStore(), nearby: useNearbyPlaces(),
        emergency: useEmergencyCandidates(), detail: usePlace(ref('p1')),
        duplicates: useDuplicateCheck(ref('New restroom'), ref({ lat: 14.5547, lng: 121.0244 })),
        me: useMe(), reviews: useReviews(ref('p1')) }
    })
    await loc.refresh()
    await vi.waitFor(() => {
      expect(nearby.isSuccess.value).toBe(true)
      expect(emergency.isSuccess.value).toBe(true)
      expect(detail.isSuccess.value).toBe(true)
      expect(duplicates.isSuccess.value).toBe(true)
      expect(me.isSuccess.value).toBe(true)
      expect(reviews.isSuccess.value).toBe(true)
    })
    expect(nearby.fetchStatus.value).toBe('idle')
    expect(emergency.fetchStatus.value).toBe('idle')
    expect(detail.data.value?.id).toBe('p1')
    expect(read.mock.calls.some(([args]) => args.radiusM === 3000)).toBe(true)
    filters.radiusM = 300
    await vi.waitFor(() => expect(read.mock.calls.some(([args]) => args.radiusM === 300)).toBe(true))
    expect(await emergency.refetch()).toMatchObject({ isSuccess: true })
    expect(onlineManager.isOnline()).toBe(false)
  })

  it('allows a local mutation without claiming to sync to a server', async () => {
    onlineManager.setOnline(false)
    const position = { lat: 14.5547, lng: 121.0244 }
    const mutation = mountQueries(() => useMutation({
      mutationFn: () => placeRepo.create({
        name: 'Offline local test CR', type: 'public', access: 'free', features: [],
        location: position, notDuplicate: true,
      }, position),
    }))
    const created = await mutation.mutateAsync()
    expect(created.status).toBe('pending')
    const key = appEnvironment.mode === 'development' ? 'taevago.mock.v1' : 'taevago.demo.v1'
    expect(JSON.parse(localStorage.getItem(key)!).places).toContainEqual(
      expect.objectContaining({ id: created.id, name: 'Offline local test CR', status: 'pending' }),
    )
    expect((await placeRepo.getById(created.id, null)).id).toBe(created.id)
    expect(mutation.isPaused.value).toBe(false)
  })

  it('keeps shared reads online and forbids queued or retried mutations', () => {
    expect(queryDefaultsFor('supabase')).toEqual({
      queries: { networkMode: 'online' }, mutations: { networkMode: 'always', retry: false },
    })
  })
})
