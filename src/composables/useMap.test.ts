import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createApp, h, nextTick, reactive, ref, type App } from 'vue'
import { useMap, type MapInput, type MapRuntime } from './useMap'
import { DEFAULT_MAP_STYLE_URL, MAP_LOAD_TIMEOUT_MS } from '@/config/map'
import type { PlaceView } from '@/types'

const center = { lat: 14.5547, lng: 121.0244 }
function place(id: string, lat = 14.555, status: PlaceView['status'] = 'live'): PlaceView {
  return { id, name: `Sample ${id}`, location: { lat, lng: 121.025 }, status } as PlaceView
}

class FakeMap {
  static instances: FakeMap[] = []
  handlers = new Map<string, () => void>()
  touchZoomRotate = { disableRotation: vi.fn() }
  addControl = vi.fn()
  fitBounds = vi.fn()
  resize = vi.fn()
  remove = vi.fn(() => { this.options.container.replaceChildren() })
  constructor(public options: { container: HTMLElement; style: string; center: [number, number] }) {
    FakeMap.instances.push(this)
  }
  on(name: string, handler: () => void) { this.handlers.set(name, handler); return this }
  fire(name: string) { this.handlers.get(name)?.() }
}

class FakeMarker {
  static instances: FakeMarker[] = []
  element: HTMLElement
  setLngLat = vi.fn(() => this)
  addTo = vi.fn((map: FakeMap) => { map.options.container.append(this.element); return this })
  remove = vi.fn(() => { this.element.remove() })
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

beforeEach(() => {
  vi.useFakeTimers()
  FakeMap.instances = []
  FakeMarker.instances = []
  FakeObserver.instances = []
  vi.stubGlobal('ResizeObserver', FakeObserver)
  root = document.createElement('div')
  document.body.append(root)
})
afterEach(() => {
  app?.unmount()
  app = undefined
  root.remove()
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

async function mount(load = vi.fn(async () => fakeRuntime)) {
  const input = reactive<MapInput>({ center, radiusM: 1000, places: [place('p1'), place('p2', 14.552, 'pending')], selectedId: null })
  const select = vi.fn()
  const element = ref<HTMLElement | null>(null)
  let api!: ReturnType<typeof useMap>
  app = createApp({
    setup() {
      api = useMap(element, input, select, load)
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
  return { input, select, api, element }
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
    expect(buttons[1].classList.contains('pending')).toBe(true)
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
    expect(root.querySelector('[aria-label="Sample p2"]')).toBeNull()
    expect(root.querySelector('[aria-label="Sample p1"]')).toBe(old)
    expect(FakeMap.instances).toHaveLength(1)
    expect(map.fitBounds).not.toHaveBeenCalled()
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
