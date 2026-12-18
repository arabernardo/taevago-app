import { onBeforeUnmount, onMounted, ref, watch, type Ref } from 'vue'
import type { Map as LibreMap, Marker } from 'maplibre-gl'
import { isMapCoordinate, mapCoordinates, MAP_LOAD_TIMEOUT_MS, radiusBounds, resolveMapStyleUrl } from '@/config/map'
import type { LatLng, PlaceView } from '@/types'

export interface MapInput {
  center: LatLng
  places: PlaceView[]
  radiusM: number
  selectedId?: string | null
}

export type MapRuntime = Pick<typeof import('maplibre-gl'), 'Map' | 'Marker' | 'NavigationControl'>

async function loadMapLibre(): Promise<MapRuntime> {
  // Load the renderer only when Map view mounts. Vite bundles the worker locally.
  const [libre, worker] = await Promise.all([
    import('maplibre-gl'),
    import('maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url'),
  ])
  libre.setWorkerUrl(worker.default)
  return libre
}

interface PlaceMarker {
  marker: Marker
  button: HTMLButtonElement
}

/** Own one renderer per mounted MapView; no dependency on GPS or repository internals. */
export function useMap(
  container: Ref<HTMLElement | null>,
  input: MapInput,
  select: (id: string) => void,
  loadRuntime: () => Promise<MapRuntime> = loadMapLibre,
) {
  const status = ref<'loading' | 'ready' | 'error'>('loading')
  const error = ref<string | null>(null)
  const warning = ref<string | null>(null)
  let map: LibreMap | null = null
  let runtime: MapRuntime | null = null
  let locationMarker: Marker | null = null
  const markers = new Map<string, PlaceMarker>()
  let observer: ResizeObserver | null = null
  let timeout: ReturnType<typeof setTimeout> | undefined
  let generation = 0
  let disposed = false
  let fitPending = true

  function clearTimer() {
    clearTimeout(timeout)
    timeout = undefined
  }

  function cleanup() {
    generation++
    clearTimer()
    observer?.disconnect()
    observer = null
    window.removeEventListener('resize', resize)
    markers.forEach(({ marker }) => marker.remove())
    markers.clear()
    locationMarker?.remove()
    locationMarker = null
    const previous = map
    map = null
    runtime = null
    try {
      previous?.remove()
    } catch {
      // A lost graphics context may prevent full renderer cleanup; keep list/retry usable.
    } finally {
      container.value?.replaceChildren()
    }
  }

  function fail(message: string) {
    cleanup()
    error.value = message
    status.value = 'error'
  }

  function fitSearchArea() {
    const el = container.value
    if (!map || !el || el.clientWidth < 2 || el.clientHeight < 2) return
    const padding = Math.min(28, Math.floor(Math.min(el.clientWidth, el.clientHeight) / 4))
    map.fitBounds(radiusBounds(input.center, input.radiusM), { padding, maxZoom: 17, duration: 0 })
    fitPending = false
  }

  function resize() {
    const el = container.value
    if (!map || !el || el.clientWidth < 2 || el.clientHeight < 2) return
    map.resize()
    // Fit once when the container becomes visible; do not reset a user's pan/zoom on every resize.
    if (fitPending) fitSearchArea()
  }

  function syncMarkers() {
    if (!map || !runtime || status.value !== 'ready') return
    const places = input.places.filter(p => isMapCoordinate(p.location))
    const ids = new Set(places.map(p => p.id))
    for (const [id, { marker }] of markers) {
      if (!ids.has(id)) {
        marker.remove()
        markers.delete(id)
      }
    }

    for (const place of places) {
      let entry = markers.get(place.id)
      if (!entry) {
        const id = place.id
        const button = document.createElement('button')
        button.type = 'button'
        button.className = 'taevago-map-pin'
        button.setAttribute('role', 'button')
        button.textContent = '🚽'
        button.addEventListener('click', event => {
          event.stopPropagation()
          select(id)
        })
        const marker = new runtime.Marker({ element: button, anchor: 'center' })
          .setLngLat(mapCoordinates(place.location)).addTo(map)
        entry = { marker, button }
        markers.set(id, entry)
      }
      entry.marker.setLngLat(mapCoordinates(place.location))
      entry.button.setAttribute('aria-label', place.name)
      const isSelected = input.selectedId === place.id
      entry.button.setAttribute('aria-pressed', String(isSelected))
      entry.button.classList.toggle('selected', isSelected)
      entry.button.classList.toggle('pending', place.status === 'pending')
    }
  }

  function syncLocation() {
    if (!map || !runtime || status.value !== 'ready') return
    if (!locationMarker) {
      const dot = document.createElement('div')
      dot.className = 'taevago-map-location'
      dot.setAttribute('role', 'img')
      dot.setAttribute('aria-label', 'Your reported location')
      locationMarker = new runtime.Marker({ element: dot, anchor: 'center' })
        .setLngLat(mapCoordinates(input.center)).addTo(map)
    }
    locationMarker.setLngLat(mapCoordinates(input.center))
  }

  async function start() {
    if (disposed) return
    cleanup()
    const request = generation
    const el = container.value
    if (!el) return
    status.value = 'loading'
    error.value = null
    warning.value = null
    fitPending = true

    timeout = setTimeout(() => {
      if (request === generation) fail('The street map took too long to load. Retry or use the list view.')
    }, MAP_LOAD_TIMEOUT_MS)

    try {
      const style = resolveMapStyleUrl(import.meta.env.VITE_MAP_STYLE_URL)
      // The result can arrive after retry, list switch or component unmount.
      const libre = await loadRuntime()
      if (request !== generation || disposed) return
      runtime = libre
      const center = mapCoordinates(input.center)
      const created = new libre.Map({
        container: el,
        style,
        center,
        zoom: 13,
        minZoom: 2,
        maxZoom: 19,
        attributionControl: { compact: false },
        dragRotate: false,
        pitchWithRotate: false,
        touchPitch: false,
        trackResize: false,
      })
      map = created
      created.touchZoomRotate.disableRotation()
      created.addControl(new libre.NavigationControl({ showCompass: false }), 'top-right')
      created.on('load', () => {
        if (request !== generation) return
        clearTimer()
        status.value = 'ready'
        syncLocation()
        syncMarkers()
        resize()
      })
      // Initial failure is bounded by the deadline. Partial tile failures do not
      // prevent marker/list use; fuller network/recovery behavior remains A5.7.
      created.on('error', () => {
        if (request === generation) warning.value = 'Some map details may be unavailable. List view still works.'
      })
      created.on('webglcontextlost', () => {
        // Remove the renderer outside its own event dispatch.
        queueMicrotask(() => {
          if (request === generation) fail('Map graphics are unavailable. Retry or use the list view.')
        })
      })
      if (typeof ResizeObserver !== 'undefined') {
        observer = new ResizeObserver(resize)
        observer.observe(el)
      }
      window.addEventListener('resize', resize)
      resize()
    } catch {
      if (request === generation) fail('Could not start the street map. Retry or use the list view.')
    }
  }

  watch(
    () => [input.center.lat, input.center.lng, input.radiusM] as const,
    (next, previous) => {
      if (next.every((value, i) => value === previous[i])) return
      if (!isMapCoordinate(input.center) || !Number.isFinite(input.radiusM) || input.radiusM <= 0) {
        fail('This location cannot be displayed on the street map. Use the list view.')
        return
      }
      fitPending = true
      syncLocation()
      resize()
    },
    { flush: 'post' },
  )
  watch(() => input.places, syncMarkers, { flush: 'post' })
  watch(() => input.selectedId, syncMarkers, { flush: 'post' })

  onMounted(() => { void start() })
  onBeforeUnmount(() => {
    disposed = true
    cleanup()
  })

  return { status, error, warning, retry: start, resize }
}
