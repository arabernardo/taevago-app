import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createApp, h, nextTick, reactive, ref, type App } from 'vue'
import { useMap, type MapInput, type MapRuntime } from './useMap'
import {
  DEFAULT_MAP_STYLE_URL, MAP_LOAD_TIMEOUT_MS, MAP_SLOW_LOAD_MS, MAP_LOCATION_LABELS, radiusBounds,
  searchRadiusFeature, SEARCH_RADIUS_SOURCE_ID, SEARCH_RADIUS_FILL_ID, SEARCH_RADIUS_LINE_ID,
} from '@/config/map'
import type { LatLng, PlaceView } from '@/types'
import type { Feature, FeatureCollection, Point } from 'geojson'
type SourceData = Feature | FeatureCollection
import { RESTROOM_SOURCE_ID, RESTROOM_LAYER_ID } from './restroomMarkers'

function cluster(id = 11, count = 2, revision = 1): Feature<Point> {
  return { type: 'Feature', geometry: { type: 'Point', coordinates: [121.025, 14.555] },
    properties: { cluster: true, cluster_id: id, point_count: count, revision } }
}

class FakeSource {
  features: Feature[]
  leaves: Feature[]
  constructor(public data: SourceData) {
    this.features = data.type === 'FeatureCollection' ? data.features : [data]
    this.leaves = this.features
  }
  setData = vi.fn(async (data: SourceData) => {
    this.data = data
    this.features = data.type === 'FeatureCollection' ? data.features : [data]
    this.leaves = this.features
  })
  getClusterExpansionZoom = vi.fn(async (_id: number) => 15)
  getClusterLeaves = vi.fn(async (_id: number, _limit: number, _offset: number) => this.leaves)
}

const center = { lat: 14.5547, lng: 121.0244 }
function place(id: string, lat = 14.555, status: PlaceView['status'] = 'live'): PlaceView {
  return { id, name: `Sample ${id}`, location: { lat, lng: 121.025 }, status } as PlaceView
}

class FakeMap {
  static instances: FakeMap[] = []
  handlers = new Map<string, (event?: { lngLat: LatLng }) => void>()
  touchZoomRotate = { disableRotation: vi.fn() }
  sources = new Map<string, FakeSource>()
  get source() { return this.sources.get(RESTROOM_SOURCE_ID)! }
  get searchRadius() { return this.sources.get(SEARCH_RADIUS_SOURCE_ID)! }
  loaded = true
  addSource = vi.fn((id: string, options: { data: SourceData }) => {
    this.sources.set(id, new FakeSource(options.data))
    return this
  })
  addLayer = vi.fn((_layer: { id: string }) => {})
  getSource = vi.fn((id: string) => this.sources.get(id))
  isSourceLoaded = vi.fn(() => this.loaded)
  querySourceFeatures = vi.fn(() => this.source.features)
  getCenter = vi.fn(() => center)
  getZoom = vi.fn(() => 13)
  getMaxZoom = vi.fn(() => 19)
  easeTo = vi.fn()
  addControl = vi.fn()
  fitBounds = vi.fn()
  resize = vi.fn()
  remove = vi.fn(() => { this.options.container.replaceChildren() })
  constructor(public options: { container: HTMLElement; style: string; center: [number, number] }) {
    FakeMap.instances.push(this)
  }
  on(name: string, handler: (event?: { lngLat: LatLng }) => void) { this.handlers.set(name, handler); return this }
  off(name: string, handler: (event?: { lngLat: LatLng }) => void) { if (this.handlers.get(name) === handler) this.handlers.delete(name); return this }
  fire(name: string, event?: { lngLat: LatLng }) { this.handlers.get(name)?.(event) }
}

class FakeMarker {
  static instances: FakeMarker[] = []
  element: HTMLElement
  setLngLat = vi.fn(() => this)
  addTo = vi.fn((map: FakeMap) => { map.options.container.append(this.element); return this })
  remove = vi.fn(() => { this.element.remove() })
  getElement = () => this.element
  constructor({ element }: { element: HTMLElement }) {
    this.element = element
    FakeMarker.instances.push(this)
  }
}

class FakeObserver {
  static instances: FakeObserver[] = []
  observe = vi.fn()
  disconnect = vi.fn()
  constructor(public callback: () => void) { FakeObserver.instances.push(this) }
}

const fakeRuntime = { Map: FakeMap, Marker: FakeMarker, NavigationControl: class {} } as unknown as MapRuntime
let app: App | undefined
let root: HTMLElement
let onlineSpy: { mockReturnValue: (value: boolean) => unknown }

beforeEach(() => {
  vi.useFakeTimers()
  FakeMap.instances = []
  FakeMarker.instances = []
  FakeObserver.instances = []
  vi.stubGlobal('ResizeObserver', FakeObserver)
  onlineSpy = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(true)
  root = document.createElement('div')
  document.body.append(root)
})
afterEach(() => {
  app?.unmount()
  app = undefined
  root.remove()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  vi.useRealTimers()
})

function setOnline(value: boolean) {
  onlineSpy.mockReturnValue(value)
  window.dispatchEvent(new Event(value ? 'online' : 'offline'))
}

async function mount(load = vi.fn(async () => fakeRuntime), initial: Partial<MapInput> = {}) {
  const input = reactive<MapInput>({ center, radiusM: 1000, places: [place('p1'), place('p2', 14.552, 'pending')], selectedId: null, ...initial })
  const select = vi.fn()
  const pick = vi.fn()
  const element = ref<HTMLElement | null>(null)
  let api!: ReturnType<typeof useMap>
  app = createApp({
    setup() {
      api = useMap(element, input, select, load, pick)
      return () => h('div', { ref: (value: unknown) => {
        if (value instanceof HTMLElement) {
          Object.defineProperties(value, {
            clientWidth: { value: 360, configurable: true },
            clientHeight: { value: 400, configurable: true },
          })
          element.value = value
        }
      } })
    },
  })
  app.mount(root)
  await Promise.resolve()
  await nextTick()
  return { input, select, api, element, pick }
}

describe('MapLibre lifecycle and existing selection contract', () => {
  it('loads one renderer with the real style, coordinates and attribution, and renders accessible markers', async () => {
    const { api, select } = await mount()
    const map = FakeMap.instances[0]
    expect(api.status.value).toBe('loading')
    expect(map.options).toMatchObject({
      center: [121.0244, 14.5547],
      style: DEFAULT_MAP_STYLE_URL,
      attributionControl: { compact: false },
    })
    map.fire('load')
    expect(api.status.value).toBe('ready')
    expect(FakeMarker.instances).toHaveLength(3)
    expect(FakeMarker.instances[0].setLngLat).toHaveBeenCalledWith([121.0244, 14.5547])
    const buttons = root.querySelectorAll<HTMLButtonElement>('button.taevago-map-pin')
    expect(buttons).toHaveLength(2)
    expect(buttons[0].getAttribute('aria-label')).toBe('Sample p1')
    expect(buttons[0].querySelector('img')?.getAttribute('src')).toBe('/icons/icon-192.png')
    expect(buttons[1].getAttribute('aria-label')).toBe('Sample p2, unverified')
    expect(buttons[1].classList.contains('pending')).toBe(true)
    expect(map.addSource).toHaveBeenCalledWith(RESTROOM_SOURCE_ID, expect.objectContaining({
      type: 'geojson', cluster: true, clusterRadius: 48, clusterMaxZoom: 19,
      clusterProperties: { revision: ['max', ['get', 'revision']] },
    }))
    expect(map.addLayer).toHaveBeenCalledWith(expect.objectContaining({ id: RESTROOM_LAYER_ID, source: RESTROOM_SOURCE_ID }))
    buttons[0].click()
    expect(select).toHaveBeenCalledWith('p1')
  })

  it('updates selection and filtered markers without recreating the renderer or resetting the camera', async () => {
    const { input } = await mount()
    const map = FakeMap.instances[0]
    map.fire('load')
    const old = root.querySelector<HTMLButtonElement>('button.taevago-map-pin')!
    map.fitBounds.mockClear()
    input.selectedId = 'p1'
    await nextTick()
    expect(old.getAttribute('aria-pressed')).toBe('true')
    expect(old.classList.contains('selected')).toBe(true)
    input.places = [place('p1', 14.56), place('p3')]
    await nextTick()
    expect(root.querySelectorAll('button.taevago-map-pin')).toHaveLength(2)
    expect(root.querySelector('[aria-label="Sample p2, unverified"]')).toBeNull()
    expect(map.source.setData).toHaveBeenCalledWith(expect.objectContaining({
      features: expect.arrayContaining([expect.objectContaining({ properties: { placeId: 'p3', revision: 2 } })]),
    }))
    expect(root.querySelector('[aria-label="Sample p1"]')).toBe(old)
    expect(FakeMap.instances).toHaveLength(1)
    expect(map.fitBounds).not.toHaveBeenCalled()
  })

  it('shows one numbered button for duplicate cluster tiles and expands on tap without selecting a restroom', async () => {
    const { api, select } = await mount()
    const map = FakeMap.instances[0]
    map.fire('load')
    map.source.features = [cluster(), cluster()]
    map.fire('render')
    const buttons = root.querySelectorAll<HTMLButtonElement>('button.taevago-map-cluster')
    expect(buttons).toHaveLength(1)
    expect(buttons[0].textContent).toBe('2')
    expect(buttons[0].getAttribute('aria-label')).toBe('2 restrooms. Tap to expand group.')
    expect(root.querySelectorAll('button.taevago-map-pin')).toHaveLength(0)
    buttons[0].click()
    await Promise.resolve()
    expect(map.source.getClusterExpansionZoom).toHaveBeenCalledWith(11)
    expect(map.easeTo).toHaveBeenCalledWith({ zoom: 15, center: [121.025, 14.555], duration: 250 })
    expect(api.clusterChoice.value).toBeNull()
    expect(select).not.toHaveBeenCalled()
  })

  it('offers a list of individual restrooms when a group cannot split within maximum zoom', async () => {
    const { api, select, input } = await mount()
    const map = FakeMap.instances[0]
    input.places = [place('p1'), place('p2', 14.555, 'pending')]
    await nextTick()
    map.fire('load')
    map.source.features = [cluster()]
    map.source.getClusterExpansionZoom.mockResolvedValue(20)
    map.getZoom.mockReturnValue(19)
    map.fire('render')
    root.querySelector<HTMLButtonElement>('.taevago-map-cluster')!.click()
    await Promise.resolve()
    await Promise.resolve()
    expect(map.source.getClusterLeaves).toHaveBeenCalledWith(11, 2, 0)
    expect(api.clusterChoice.value).toEqual({ count: 2, places: input.places })
    expect(map.easeTo).not.toHaveBeenCalled()
    api.choosePlace('p2')
    expect(select).toHaveBeenCalledWith('p2')
    expect(api.clusterChoice.value).toBeNull()
  })

  it('clears old clusters immediately on filtering and rejects stale tiles and pending expansion', async () => {
    const { input, api } = await mount()
    const map = FakeMap.instances[0]
    map.fire('load')
    map.source.features = [cluster()]
    map.fire('render')
    let resolve!: (zoom: number) => void
    map.source.getClusterExpansionZoom.mockImplementationOnce(() => new Promise(yes => { resolve = yes }))
    root.querySelector<HTMLButtonElement>('.taevago-map-cluster')!.click()
    input.places = [place('p1')]
    map.loaded = false
    await nextTick()
    expect(root.querySelector('.taevago-map-cluster')).toBeNull()
    resolve(15)
    await Promise.resolve()
    expect(map.easeTo).not.toHaveBeenCalled()
    expect(api.clusterChoice.value).toBeNull()
    map.loaded = true
    const latest = map.source.features
    map.source.features = [cluster()]
    map.fire('render')
    expect(root.querySelector('.taevago-map-cluster')).toBeNull()
    map.source.features = latest
    map.fire('render')
    expect(root.querySelectorAll('.taevago-map-pin')).toHaveLength(1)
  })

  it('cancels a cluster chooser on map movement and keeps list fallback on lookup error', async () => {
    const { api } = await mount()
    const map = FakeMap.instances[0]
    map.fire('load')
    map.source.features = [cluster()]
    map.source.getClusterExpansionZoom.mockResolvedValue(20)
    map.fire('render')
    const button = root.querySelector<HTMLButtonElement>('.taevago-map-cluster')!
    button.click()
    await Promise.resolve()
    await Promise.resolve()
    expect(api.clusterChoice.value?.count).toBe(2)
    map.fire('movestart')
    expect(api.clusterChoice.value).toBeNull()
    map.source.getClusterExpansionZoom.mockRejectedValueOnce(new Error('lookup error'))
    button.click()
    await Promise.resolve()
    expect(api.warning.value).toMatch(/list view/)
    expect(api.status.value).toBe('ready')
  })

  it('creates the radius overlay beneath the restroom layer and updates it on center/radius changes only', async () => {
    const { input } = await mount()
    const map = FakeMap.instances[0]
    map.fire('load')
    expect(map.searchRadius.data).toEqual(searchRadiusFeature(center, 1000))
    expect(map.addLayer.mock.calls.map(([layer]) => layer.id)).toEqual([
      SEARCH_RADIUS_FILL_ID, SEARCH_RADIUS_LINE_ID, RESTROOM_LAYER_ID,
    ])
    input.radiusM = 300
    await nextTick()
    expect(map.searchRadius.setData).toHaveBeenCalledWith(searchRadiusFeature(center, 300))
    const moved = { lat: 14.6, lng: 121.1 }
    input.center = moved
    await nextTick()
    expect(map.searchRadius.setData).toHaveBeenLastCalledWith(searchRadiusFeature(moved, 300))
    expect(map.searchRadius.setData).toHaveBeenCalledTimes(2)
    input.places = []
    input.selectedId = 'p1'
    await nextTick()
    expect(map.searchRadius.setData).toHaveBeenCalledTimes(2)
    expect(map.searchRadius.data).toEqual(searchRadiusFeature(moved, 300))
    expect(map.source.features).toHaveLength(0)
  })

  it('keeps radius and camera unchanged when mock/uncertain GPS appearance changes', async () => {
    const { input } = await mount()
    const map = FakeMap.instances[0]
    map.fire('load')
    map.fitBounds.mockClear()
    const dot = root.querySelector<HTMLElement>('.taevago-map-location')!
    expect(dot.dataset.locationStatus).toBe('reported')
    expect(dot.getAttribute('aria-label')).toBe(MAP_LOCATION_LABELS.reported)
    input.locationStatus = 'mock'
    await nextTick()
    expect(dot.dataset.locationStatus).toBe('mock')
    expect(dot.getAttribute('aria-label')).toBe(MAP_LOCATION_LABELS.mock)
    input.locationStatus = 'uncertain'
    await nextTick()
    expect(dot.dataset.locationStatus).toBe('uncertain')
    expect(dot.getAttribute('aria-label')).toBe(MAP_LOCATION_LABELS.uncertain)
    expect(map.fitBounds).not.toHaveBeenCalled()
    expect(map.searchRadius.setData).not.toHaveBeenCalled()
    expect(root.querySelector('.taevago-map-location')).toBe(dot)
  })

  it('recenters the latest search area without altering selection, filters, or marker data', async () => {
    const { input, api, select } = await mount()
    const map = FakeMap.instances[0]
    api.recenter()
    expect(map.fitBounds).toHaveBeenCalledTimes(1)
    map.fire('load')
    input.selectedId = 'p1'
    input.radiusM = 500
    input.center = { lat: 14.6, lng: 121.1 }
    await nextTick()
    map.source.features = [cluster()]
    map.source.getClusterExpansionZoom.mockResolvedValue(20)
    map.fire('render')
    root.querySelector<HTMLButtonElement>('.taevago-map-cluster')!.click()
    await Promise.resolve()
    await Promise.resolve()
    expect(api.clusterChoice.value?.count).toBe(2)
    map.fitBounds.mockClear()
    map.searchRadius.setData.mockClear()
    map.source.setData.mockClear()
    api.recenter()
    expect(api.clusterChoice.value).toBeNull()
    expect(map.fitBounds).toHaveBeenCalledWith(radiusBounds(input.center, 500), {
      padding: 28, maxZoom: 17, duration: 0,
    })
    expect(input.selectedId).toBe('p1')
    expect(input.places).toHaveLength(2)
    expect(map.searchRadius.setData).not.toHaveBeenCalled()
    expect(map.source.setData).not.toHaveBeenCalled()
    expect(select).not.toHaveBeenCalled()
  })

  it('falls back to the retry/list state when the latest radius update fails', async () => {
    const { input, api } = await mount()
    const map = FakeMap.instances[0]
    map.fire('load')
    map.searchRadius.setData.mockRejectedValueOnce(new Error('source unavailable'))
    input.radiusM = 2000
    await nextTick()
    await Promise.resolve()
    expect(api.status.value).toBe('error')
    expect(api.error.value).toMatch(/search radius/)
    expect(map.remove).toHaveBeenCalledOnce()
  })

  it('ignores a failed obsolete radius update after a newer update succeeds', async () => {
    const { input, api } = await mount()
    const map = FakeMap.instances[0]
    map.fire('load')
    let reject!: (error: Error) => void
    map.searchRadius.setData.mockImplementationOnce(() => new Promise((_resolve, no) => { reject = no }))
    input.radiusM = 300
    await nextTick()
    input.radiusM = 2000
    await nextTick()
    reject(new Error('obsolete update'))
    await Promise.resolve()
    expect(api.status.value).toBe('ready')
    expect(map.searchRadius.data).toEqual(searchRadiusFeature(center, 2000))
  })

  it('resizes with the container and refits only on changed radius or center', async () => {
    const { input, api } = await mount()
    const map = FakeMap.instances[0]
    map.fire('load')
    map.fitBounds.mockClear()
    map.resize.mockClear()
    FakeObserver.instances[0].callback()
    api.resize()
    expect(map.resize).toHaveBeenCalledTimes(2)
    expect(map.fitBounds).not.toHaveBeenCalled()
    input.radiusM = 500
    await nextTick()
    expect(map.fitBounds).toHaveBeenCalledOnce()
    input.center = { lat: 14.6, lng: 121.1 }
    await nextTick()
    expect(map.fitBounds).toHaveBeenCalledTimes(2)
    expect(FakeMarker.instances[0].setLngLat).toHaveBeenCalledWith([121.1, 14.6])
    input.center = { lat: 14.6, lng: 121.1 }
    await nextTick()
    expect(map.fitBounds).toHaveBeenCalledTimes(2)
  })

  it('cleans up markers, resize observer and renderer when leaving map view', async () => {
    await mount()
    const map = FakeMap.instances[0]
    map.fire('load')
    app!.unmount()
    app = undefined
    expect(map.remove).toHaveBeenCalledOnce()
    expect(map.handlers.has('render')).toBe(false)
    expect(map.handlers.has('movestart')).toBe(false)
    expect(FakeObserver.instances[0].disconnect).toHaveBeenCalledOnce()
    expect(FakeMarker.instances.every(m => m.remove.mock.calls.length === 1)).toBe(true)
    expect(vi.getTimerCount()).toBe(0)
  })

  it('times out a failed initial map load, exposes retry and ignores late events', async () => {
    const { api } = await mount()
    const map = FakeMap.instances[0]
    await vi.advanceTimersByTimeAsync(MAP_LOAD_TIMEOUT_MS)
    expect(api.status.value).toBe('error')
    expect(api.error.value).toMatch(/too long/)
    expect(map.remove).toHaveBeenCalledOnce()
    map.fire('load')
    expect(api.status.value).toBe('error')
    await api.retry()
    expect(api.status.value).toBe('loading')
    FakeMap.instances[1].fire('load')
    expect(api.status.value).toBe('ready')
    expect(api.error.value).toBeNull()
  })

  it('keeps showing markers after a partial tile error and offers retry after graphics loss', async () => {
    const { api } = await mount()
    const map = FakeMap.instances[0]
    map.fire('load')
    map.fire('error')
    expect(api.status.value).toBe('ready')
    expect(api.warning.value).toMatch(/List view/)
    expect(root.querySelectorAll('button.taevago-map-pin')).toHaveLength(2)
    map.fire('webglcontextlost')
    await Promise.resolve()
    expect(api.status.value).toBe('error')
    expect(api.error.value).toMatch(/graphics/)
    expect(map.remove).toHaveBeenCalledOnce()
  })

  it('shows a slow-load message before the deadline and clears both timers on load', async () => {
    const { api } = await mount()
    await vi.advanceTimersByTimeAsync(MAP_SLOW_LOAD_MS - 1)
    expect(api.slow.value).toBe(false)
    await vi.advanceTimersByTimeAsync(1)
    expect(api.slow.value).toBe(true)
    expect(api.status.value).toBe('loading')
    FakeMap.instances[0].fire('load')
    expect(api.slow.value).toBe(false)
    expect(vi.getTimerCount()).toBe(0)
    await vi.advanceTimersByTimeAsync(MAP_LOAD_TIMEOUT_MS)
    expect(api.status.value).toBe('ready')
  })

  it('skips renderer loading when offline and offers manual retry on reconnection', async () => {
    onlineSpy.mockReturnValue(false)
    const load = vi.fn(async () => fakeRuntime)
    const { api } = await mount(load)
    expect(api.status.value).toBe('error')
    expect(api.offline.value).toBe(true)
    expect(api.error.value).toMatch(/offline/)
    expect(load).not.toHaveBeenCalled()
    expect(vi.getTimerCount()).toBe(0)
    await api.retry()
    expect(load).not.toHaveBeenCalled()
    setOnline(true)
    expect(api.error.value).toMatch(/Connection restored/)
    expect(api.offline.value).toBe(false)
    expect(load).not.toHaveBeenCalled()
    await api.retry()
    FakeMap.instances[0].fire('load')
    expect(api.status.value).toBe('ready')
  })

  it('invalidates a pending import as soon as the connection drops', async () => {
    let resolve!: (runtime: MapRuntime) => void
    const { api } = await mount(vi.fn(() => new Promise(yes => { resolve = yes })))
    setOnline(false)
    expect(api.status.value).toBe('error')
    expect(vi.getTimerCount()).toBe(0)
    resolve(fakeRuntime)
    await Promise.resolve()
    expect(FakeMap.instances).toHaveLength(0)
    expect(api.error.value).toMatch(/offline/)
  })

  it('retains existing Explore pins and current inputs during loss and explicit recovery', async () => {
    const { input, api, select } = await mount()
    const old = FakeMap.instances[0]
    old.fire('load')
    input.radiusM = 500
    input.selectedId = 'p1'
    await nextTick()
    setOnline(false)
    expect(api.status.value).toBe('ready')
    expect(api.warning.value).toMatch(/offline/)
    root.querySelector<HTMLButtonElement>('[aria-label="Sample p1"]')!.click()
    expect(select).toHaveBeenCalledWith('p1')
    expect(old.remove).not.toHaveBeenCalled()
    setOnline(true)
    expect(api.warning.value).toMatch(/Connection restored/)
    expect(FakeMap.instances).toHaveLength(1)
    await api.retry()
    old.fire('error')
    old.fire('load')
    expect(api.status.value).toBe('loading')
    const replacement = FakeMap.instances[1]
    replacement.fire('load')
    expect(api.warning.value).toBeNull()
    expect(replacement.searchRadius.data).toEqual(searchRadiusFeature(center, 500))
    expect(root.querySelector('[aria-label="Sample p1"]')?.getAttribute('aria-pressed')).toBe('true')
    expect(input.places).toHaveLength(2)
  })

  it('retains an initial partial-error warning when a load event still arrives', async () => {
    const { api } = await mount()
    const map = FakeMap.instances[0]
    map.fire('error')
    expect(api.slow.value).toBe(true)
    map.fire('load')
    expect(api.status.value).toBe('ready')
    expect(api.warning.value).toMatch(/Some map details/)
    expect(api.slow.value).toBe(false)
  })

  it('stops listening to connectivity after unmount', async () => {
    const { api } = await mount()
    FakeMap.instances[0].fire('load')
    app!.unmount()
    app = undefined
    setOnline(false)
    expect(api.offline.value).toBe(false)
    expect(vi.getTimerCount()).toBe(0)
  })

  it('handles renderer import failure without crashing the rest of the page', async () => {
    const load = vi.fn().mockRejectedValueOnce(new Error('unavailable')).mockResolvedValueOnce(fakeRuntime)
    const { api } = await mount(load)
    await nextTick()
    expect(api.status.value).toBe('error')
    expect(api.error.value).toMatch(/list view/)
    await api.retry()
    expect(api.status.value).toBe('loading')
  })

  it('ignores a renderer import resolving after unmount', async () => {
    let resolve!: (runtime: MapRuntime) => void
    const load = vi.fn(() => new Promise<MapRuntime>(yes => { resolve = yes }))
    await mount(load)
    app!.unmount()
    app = undefined
    resolve(fakeRuntime)
    await Promise.resolve()
    await nextTick()
    expect(FakeMap.instances).toHaveLength(0)
    expect(vi.getTimerCount()).toBe(0)
  })
})

describe('Add CR map picking', () => {
  it('renders a separate draft pin and contribution boundary, not restroom clusters, and emits a tap', async () => {
    const { input, pick, select, api } = await mount(undefined, { picking: true, radiusM: 150, pickedPosition: center })
    const map = FakeMap.instances[0]
    map.fire('load')
    expect(map.searchRadius.data).toEqual(searchRadiusFeature(center, 150))
    expect(map.sources.has(RESTROOM_SOURCE_ID)).toBe(false)
    const pin = root.querySelector('.taevago-map-picked-pin')
    expect(pin?.getAttribute('aria-label')).toBe('Proposed restroom pin')
    expect(root.querySelector('.taevago-map-location')).not.toBeNull()
    const picked = { lat: 14.555, lng: 121.024 }
    map.fitBounds.mockClear()
    map.fire('click', { lngLat: picked })
    expect(pick).toHaveBeenCalledWith(picked)
    expect(select).not.toHaveBeenCalled()
    input.pickedPosition = picked
    await nextTick()
    expect(FakeMarker.instances[1].setLngLat).toHaveBeenLastCalledWith([picked.lng, picked.lat])
    expect(root.querySelector('.taevago-map-picked-pin')).toBe(pin)
    expect(map.fitBounds).not.toHaveBeenCalled()
    api.recenter()
    expect(pick).toHaveBeenCalledOnce()
    expect(input.pickedPosition).toEqual(picked)
  })

  it('allows keyboard/map center picking and normalizes wrapped longitudes while rejecting invalid taps', async () => {
    const { api, pick } = await mount(undefined, { picking: true, pickedPosition: center })
    const map = FakeMap.instances[0]
    api.pickMapCenter()
    expect(pick).not.toHaveBeenCalled()
    map.fire('load')
    map.getCenter.mockReturnValue({ lat: 14.55, lng: 481 })
    api.pickMapCenter()
    expect(pick).toHaveBeenCalledWith({ lat: 14.55, lng: 121 })
    map.fire('click', { lngLat: { lat: 90, lng: 121 } })
    map.fire('click', { lngLat: { lat: 14, lng: NaN } })
    expect(pick).toHaveBeenCalledOnce()
    app!.unmount()
    app = undefined
    map.fire('click', { lngLat: center })
    expect(pick).toHaveBeenCalledOnce()
    expect(FakeMarker.instances.every(marker => marker.remove.mock.calls.length === 1)).toBe(true)
  })

  it('blocks picking on incomplete street tiles and offline, preserves draft, and recovers on retry', async () => {
    const { api, input, pick } = await mount(undefined, { picking: true, pickedPosition: center })
    const old = FakeMap.instances[0]
    old.fire('load')
    expect(api.canPick.value).toBe(true)
    old.fire('error')
    expect(api.canPick.value).toBe(false)
    old.fire('click', { lngLat: center })
    api.pickMapCenter()
    expect(pick).not.toHaveBeenCalled()
    setOnline(false)
    expect(api.warning.value).toMatch(/GPS/)
    setOnline(true)
    expect(api.canPick.value).toBe(false)
    await api.retry()
    FakeMap.instances[1].fire('load')
    expect(api.canPick.value).toBe(true)
    expect(input.pickedPosition).toEqual(center)
    expect(root.querySelector('.taevago-map-picked-pin')).not.toBeNull()
    api.pickMapCenter()
    expect(pick).toHaveBeenCalledWith(center)
  })

  it('does not pick locations in normal Explore mode', async () => {
    const { api, pick } = await mount()
    const map = FakeMap.instances[0]
    map.fire('load')
    api.pickMapCenter()
    map.fire('click', { lngLat: center })
    expect(pick).not.toHaveBeenCalled()
    expect(root.querySelector('.taevago-map-picked-pin')).toBeNull()
  })
})
