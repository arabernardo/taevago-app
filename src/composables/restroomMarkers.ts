import { Map as LibreMap, type Marker, type GeoJSONSource, setWorkerUrl } from 'maplibre-gl'
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url'
import type { Feature, FeatureCollection, Point } from 'geojson'
import { isMapCoordinate, mapCoordinates } from '@/config/map'
import type { PlaceView } from '@/types'

setWorkerUrl(workerUrl)

export const RESTROOM_SOURCE_ID = 'taevago-restrooms'
export const RESTROOM_LAYER_ID = 'taevago-restroom-marker-index'
export const CLUSTER_RADIUS_PX = 48
export const CLUSTER_MAX_ZOOM = 19
const CLUSTER_LIST_LIMIT = 100

interface RestroomInput {
  places: PlaceView[]
  selectedId?: string | null
}

export interface ClusterChoice {
  count: number
  places: PlaceView[]
}

type Coordinates = [number, number]
type MarkerModel =
  | { kind: 'place'; key: string; place: PlaceView; coordinates: Coordinates }
  | { kind: 'cluster'; key: string; clusterId: number; count: number; coordinates: Coordinates }

interface MarkerEntry {
  marker: Marker
  button: HTMLButtonElement
  model: MarkerModel
}

export function restroomFeatures(places: PlaceView[], revision: number): FeatureCollection<Point> {
  const seen = new Set<string>()
  const features: Feature<Point>[] = []
  for (const place of places) {
    if (seen.has(place.id) || !isMapCoordinate(place.location)) continue
    seen.add(place.id)
    features.push({
      type: 'Feature',
      id: place.id,
      geometry: { type: 'Point', coordinates: mapCoordinates(place.location) },
      properties: { placeId: place.id, revision },
    })
  }
  return { type: 'FeatureCollection', features }
}

/** MapLibre returns features per loaded tile. Dedupe tile copies and reject old index revisions. */
export function restroomMarkerModels(features: Feature[], places: PlaceView[], revision: number): MarkerModel[] {
  const result = new Map<string, MarkerModel>()
  const byId = new Map(places.map(p => [p.id, p]))
  for (const feature of features) {
    const props = feature.properties
    if (feature.geometry.type !== 'Point' || !props || props.revision !== revision) continue
    const [lng, lat] = feature.geometry.coordinates
    if (!isMapCoordinate({ lat, lng })) continue
    if (props.cluster === true) {
      const clusterId = props.cluster_id
      const count = props.point_count
      if (!Number.isSafeInteger(clusterId) || clusterId < 0 || !Number.isSafeInteger(count) || count < 2) continue
      const key = `cluster:${clusterId}`
      result.set(key, { kind: 'cluster', key, clusterId, count, coordinates: [lng, lat] })
    } else if (typeof props.placeId === 'string') {
      const place = byId.get(props.placeId)
      if (!place || !isMapCoordinate(place.location)) continue
      const key = `place:${place.id}`
      // Use the original coordinates, not the tile-quantized point.
      result.set(key, { kind: 'place', key, place, coordinates: mapCoordinates(place.location) })
    }
  }
  return [...result.values()]
}

/**
 * MapLibre's built-in GeoJSON clustering handles grouping in its local worker.
 * HTML buttons mirror the loaded features so both groups and pins support keyboard/touch.
 */
export function createRestroomMarkers(
  map: LibreMap,
  MarkerClass: typeof Marker,
  input: RestroomInput,
  select: (id: string) => void,
  showChoice: (choice: ClusterChoice | null) => void,
  warn: (message: string) => void,
) {
  const entries = new Map<string, MarkerEntry>()
  // Cluster IDs are valid only for their source's current index revision.
  let revision = 1
  let clusterRequest = 0
  let alive = true

  map.addSource(RESTROOM_SOURCE_ID, {
    type: 'geojson',
    data: restroomFeatures(input.places, revision),
    cluster: true,
    clusterRadius: CLUSTER_RADIUS_PX,
    clusterMaxZoom: CLUSTER_MAX_ZOOM,
    maxzoom: CLUSTER_MAX_ZOOM + 1,
    // Each source update uses a new revision, also propagated onto cluster features.
    clusterProperties: { revision: ['max', ['get', 'revision']] },
  })
  // An active transparent layer makes the local source tiles available; HTML buttons
  // are the visible, accessible markers. No restroom coordinates go to the tile service.
  map.addLayer({
    id: RESTROOM_LAYER_ID, type: 'circle', source: RESTROOM_SOURCE_ID,
    paint: { 'circle-radius': 1, 'circle-opacity': 0 },
  })
  const source = map.getSource<GeoJSONSource>(RESTROOM_SOURCE_ID)
  if (!source) throw new Error('Restroom source was not initialized.')

  function clearChoice() {
    clusterRequest++
    showChoice(null)
  }

  function pick(id: string) {
    if (!alive || !input.places.some(p => p.id === id)) return
    clearChoice()
    select(id)
  }

  async function expandCluster(model: Extract<MarkerModel, { kind: 'cluster' }>) {
    const request = ++clusterRequest
    const activeRevision = revision
    showChoice(null)
    const isCurrent = () => alive && request === clusterRequest && activeRevision === revision
    try {
      const zoom = await source!.getClusterExpansionZoom(model.clusterId)
      if (!isCurrent()) return
      if (Number.isFinite(zoom) && zoom > map.getZoom() + 0.01 && zoom <= map.getMaxZoom()) {
        map.easeTo({ center: model.coordinates, zoom, duration: 250 })
        return
      }

      // Exact/near-identical coordinates may never split at the map's maximum zoom.
      const leaves = await source!.getClusterLeaves(model.clusterId, Math.min(model.count, CLUSTER_LIST_LIMIT), 0)
      if (!isCurrent()) return
      const byId = new Map(input.places.map(p => [p.id, p]))
      const seen = new Set<string>()
      const places: PlaceView[] = []
      for (const leaf of leaves) {
        const id = leaf.properties?.placeId
        const place = typeof id === 'string' ? byId.get(id) : undefined
        if (!place || seen.has(place.id)) continue
        seen.add(place.id)
        places.push(place)
      }
      if (places.length) showChoice({ count: model.count, places })
      else warn('Could not open this group. Use the list view to choose a restroom.')
    } catch {
      if (isCurrent()) warn('Could not open this group. Try again or use the list view.')
    }
  }

  function createEntry(model: MarkerModel): MarkerEntry {
    const button = document.createElement('button')
    button.type = 'button'
    button.setAttribute('role', 'button')
    button.className = model.kind === 'place' ? 'taevago-map-pin' : 'taevago-map-cluster'
    if (model.kind === 'place') {
      const icon = document.createElement('img')
      icon.src = `${import.meta.env.BASE_URL}icons/icon-192.png`
      icon.alt = ''
      icon.draggable = false
      button.append(icon)
    }
    const marker = new MarkerClass({ element: button, anchor: 'center' })
      .setLngLat(model.coordinates).addTo(map)
    const entry = { button, marker, model }
    button.addEventListener('click', event => {
      event.stopPropagation()
      if (!alive) return
      const current = entry.model
      if (current.kind === 'place') pick(current.place.id)
      else void expandCluster(current)
    })
    return entry
  }

  function updateEntry(entry: MarkerEntry, model: MarkerModel) {
    if (entry.model.coordinates[0] !== model.coordinates[0] || entry.model.coordinates[1] !== model.coordinates[1]) {
      entry.marker.setLngLat(model.coordinates)
    }
    entry.model = model
    if (model.kind === 'cluster') {
      const label = model.count > 99 ? '99+' : String(model.count)
      if (entry.button.textContent !== label) entry.button.textContent = label
      entry.button.setAttribute('aria-label', `${model.count} restrooms. Tap to expand group.`)
    } else {
      const pending = model.place.status === 'pending'
      const selected = input.selectedId === model.place.id
      entry.button.setAttribute('aria-label', model.place.name + (pending ? ', unverified' : ''))
      entry.button.setAttribute('aria-pressed', String(selected))
      entry.button.classList.toggle('selected', selected)
      entry.button.classList.toggle('pending', pending)
    }
  }

  function removeEntry(key: string, entry: MarkerEntry) {
    entry.marker.remove()
    entries.delete(key)
  }

  function sync() {
    if (!alive || !map.isSourceLoaded(RESTROOM_SOURCE_ID)) return
    const models = restroomMarkerModels(map.querySourceFeatures(RESTROOM_SOURCE_ID), input.places, revision)
    const keys = new Set(models.map(model => model.key))
    for (const [key, entry] of entries) {
      if (!keys.has(key)) removeEntry(key, entry)
    }
    for (const model of models) {
      let entry = entries.get(model.key)
      if (!entry) {
        entry = createEntry(model)
        entries.set(model.key, entry)
      }
      updateEntry(entry, model)
    }
  }

  function updatePlaces() {
    if (!alive) return
    clearChoice()
    const activeRevision = ++revision
    const byId = new Map(input.places.filter(p => isMapCoordinate(p.location)).map(p => [p.id, p]))
    // Remove stale clusters immediately and keep only still-valid individual pins
    // while the worker builds the new index.
    for (const [key, entry] of entries) {
      const place = entry.model.kind === 'place' ? byId.get(entry.model.place.id) : undefined
      if (!place) removeEntry(key, entry)
      else updateEntry(entry, { kind: 'place', key, place, coordinates: mapCoordinates(place.location) })
    }
    void source!.setData(restroomFeatures(input.places, activeRevision)).then(() => {
      if (alive && activeRevision === revision) sync()
    }).catch(() => {
      if (alive && activeRevision === revision) warn('Could not update map pins. Use the list view.')
    })
  }

  function updateSelection() {
    for (const entry of entries.values()) {
      if (entry.model.kind === 'place') updateEntry(entry, entry.model)
    }
  }

  function destroy() {
    alive = false
    clearChoice()
    map.off('render', sync)
    map.off('movestart', clearChoice)
    for (const [key, entry] of entries) removeEntry(key, entry)
    // The enclosing map owns the layer/source and removes them with the renderer.
  }

  map.on('render', sync)
  map.on('movestart', clearChoice)
  sync()

  return { updatePlaces, updateSelection, clearChoice, pick, destroy }
}
