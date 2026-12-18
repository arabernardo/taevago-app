import { onBeforeUnmount, onMounted, ref, shallowRef, watch, type Ref } from 'vue'
import type { GeoJSONSource, Map as LibreMap, Marker } from 'maplibre-gl'
import {
  isMapCoordinate, mapCoordinates, MAP_LOAD_TIMEOUT_MS, MAP_LOCATION_LABELS,
  radiusBounds, resolveMapStyleUrl, searchRadiusFeature, SEARCH_RADIUS_SOURCE_ID,
  SEARCH_RADIUS_FILL_ID, SEARCH_RADIUS_LINE_ID, type MapLocationStatus,
} from '@/config/map'
import type { LatLng, PlaceView } from '@/types'
import { createRestroomMarkers, type ClusterChoice } from './restroomMarkers'

export interface MapInput {
  center: LatLng
  places: PlaceView[]
  radiusM: number
  selectedId?: string | null
  locationStatus?: MapLocationStatus
  picking?: boolean
  pickedPosition?: LatLng | null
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

/** Own one renderer per mounted MapView; no dependency on GPS or repository internals. */
export function useMap(
  container: Ref<HTMLElement | null>,
  input: MapInput,
  select: (id: string) => void,
  loadRuntime: () => Promise<MapRuntime> = loadMapLibre,
  pick: (point: LatLng) => void = () => {},
) {
  const status = ref<'loading' | 'ready' | 'error'>('loading')
  const error = ref<string | null>(null)
  const warning = ref<string | null>(null)
  const clusterChoice = shallowRef<ClusterChoice | null>(null)
  let map: LibreMap | null = null
  let runtime: MapRuntime | null = null
  let locationMarker: Marker | null = null
  let pickedMarker: Marker | null = null
  let restroomMarkers: ReturnType<typeof createRestroomMarkers> | null = null
  let observer: ResizeObserver | null = null
  let timeout: ReturnType<typeof setTimeout> | undefined
  let generation = 0
  let radiusUpdate = 0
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
    restroomMarkers?.destroy()
    restroomMarkers = null
    clusterChoice.value = null
    pickedMarker?.remove()
    pickedMarker = null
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
    error.value = input.picking ? message.replace(/use the list view/gi, 'cancel and use GPS') : message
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

  function addSearchRadius(created: LibreMap) {
    created.addSource(SEARCH_RADIUS_SOURCE_ID, {
      type: 'geojson', data: searchRadiusFeature(input.center, input.radiusM),
    })
    // Add beneath the restroom markers; the polygon has no interactive handler.
    created.addLayer({
      id: SEARCH_RADIUS_FILL_ID, type: 'fill', source: SEARCH_RADIUS_SOURCE_ID,
      paint: { 'fill-color': '#0f9d8a', 'fill-opacity': 0.12 },
    })
    created.addLayer({
      id: SEARCH_RADIUS_LINE_ID, type: 'line', source: SEARCH_RADIUS_SOURCE_ID,
      paint: { 'line-color': '#087d6d', 'line-opacity': 0.9, 'line-width': 2 },
    })
  }

  function syncSearchRadius() {
    if (!map || status.value !== 'ready') return
    const request = generation
    const revision = ++radiusUpdate
    const onError = () => {
      if (request === generation && revision === radiusUpdate) {
        fail('Could not update the search radius. Retry or use the list view.')
      }
    }
    try {
      const source = map.getSource<GeoJSONSource>(SEARCH_RADIUS_SOURCE_ID)
      if (!source) { onError(); return }
      void source.setData(searchRadiusFeature(input.center, input.radiusM)).catch(onError)
    } catch {
      onError()
    }
  }

  function syncLocation() {
    if (!map || !runtime || status.value !== 'ready') return
    if (!locationMarker) {
      const dot = document.createElement('div')
      dot.className = 'taevago-map-location'
      dot.setAttribute('role', 'img')
      locationMarker = new runtime.Marker({ element: dot, anchor: 'center' })
        .setLngLat(mapCoordinates(input.center)).addTo(map)
    } else {
      locationMarker.setLngLat(mapCoordinates(input.center))
    }
    const locationStatus = input.locationStatus ?? 'reported'
    const dot = locationMarker.getElement()
    dot.dataset.locationStatus = locationStatus
    dot.setAttribute('aria-label', MAP_LOCATION_LABELS[locationStatus])
  }

  function syncPickedPosition() {
    if (!map || !runtime || status.value !== 'ready' || !input.picking) return
    const position = input.pickedPosition
    if (!position || !isMapCoordinate(position)) {
      pickedMarker?.remove()
      pickedMarker = null
      return
    }
    if (!pickedMarker) {
      const icon = document.createElement('img')
      icon.src = `${import.meta.env.BASE_URL}icons/icon-192.png`
      icon.alt = 'Proposed restroom pin'
      icon.setAttribute('aria-label', 'Proposed restroom pin')
      icon.draggable = false
      icon.className = 'taevago-map-picked-pin'
      pickedMarker = new runtime.Marker({ element: icon, anchor: 'center' })
        .setLngLat(mapCoordinates(position)).addTo(map)
    } else {
      pickedMarker.setLngLat(mapCoordinates(position))
    }
  }

  function pickCoordinates(coordinates: LatLng) {
    if (disposed || !map || status.value !== 'ready' || !input.picking) return
    if (!Number.isFinite(coordinates.lng)) return
    // A repeated world on the map can report longitude outside [-180, 180].
    const lng = coordinates.lng >= -180 && coordinates.lng <= 180
      ? coordinates.lng : ((coordinates.lng + 180) % 360 + 360) % 360 - 180
    const point = { lat: coordinates.lat, lng }
    if (isMapCoordinate(point)) pick(point)
  }

  function pickMapCenter() {
    if (map && status.value === 'ready' && input.picking) pickCoordinates(map.getCenter())
  }

  function recenter() {
    if (!map || status.value !== 'ready') return
    restroomMarkers?.clearChoice()
    // Restore the full search area using the existing fix. No GPS or data request,
    // no changing filters/selection, and no animation that could disrupt touch.
    fitPending = true
    resize()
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
        try {
          status.value = 'ready'
          addSearchRadius(created)
          syncLocation()
          if (input.picking) {
            syncPickedPosition()
            created.on('click', event => {
              if (request === generation) pickCoordinates(event.lngLat)
            })
          } else {
            restroomMarkers = createRestroomMarkers(
              created, libre.Marker, input, select,
              choice => { clusterChoice.value = choice },
              message => { warning.value = message },
            )
          }
          resize()
        } catch {
          if (request === generation) fail('Could not prepare map overlays. Retry or use the list view.')
        }
      })
      // Initial failure is bounded by the deadline. Partial tile failures do not
      // prevent marker/list use; fuller network/recovery behavior remains A5.7.
      created.on('error', () => {
        if (request === generation) warning.value = input.picking
          ? 'Some map details may be unavailable. You can cancel and use GPS instead.'
          : 'Some map details may be unavailable. List view still works.'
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
      syncSearchRadius()
      syncLocation()
      resize()
    },
    { flush: 'post' },
  )
  watch(() => input.pickedPosition, syncPickedPosition, { flush: 'post' })
  watch(() => input.locationStatus, syncLocation, { flush: 'post' })
  watch(() => input.places, () => restroomMarkers?.updatePlaces(), { flush: 'post' })
  watch(() => input.selectedId, () => restroomMarkers?.updateSelection(), { flush: 'post' })

  onMounted(() => { void start() })
  onBeforeUnmount(() => {
    disposed = true
    cleanup()
  })

  return {
    status, error, warning, clusterChoice, retry: start, resize, recenter, pickMapCenter,
    closeCluster: () => restroomMarkers?.clearChoice(),
    choosePlace: (id: string) => restroomMarkers?.pick(id),
  }
}
