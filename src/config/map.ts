import type { LatLng } from '@/types'
import type { Feature, Polygon } from 'geojson'
import { EARTH_RADIUS_M } from '@/services/geo'

/** Public tile style; no account, API key or paid routing service is required. */
export const DEFAULT_MAP_STYLE_URL = 'https://tiles.openfreemap.org/styles/liberty'
export const MAP_SLOW_LOAD_MS = 5_000
export const MAP_LOAD_TIMEOUT_MS = 20_000
const MAX_MERCATOR_LAT = 85.051129
export const SEARCH_RADIUS_SOURCE_ID = 'taevago-search-radius'
export const SEARCH_RADIUS_FILL_ID = 'taevago-search-radius-fill'
export const SEARCH_RADIUS_LINE_ID = 'taevago-search-radius-line'
export const SEARCH_RADIUS_SEGMENTS = 96

export const MAP_LOCATION_LABELS = {
  reported: 'Reported location',
  mock: 'Mock location',
  uncertain: 'Reported location — check GPS',
} as const

export type MapLocationStatus = keyof typeof MAP_LOCATION_LABELS

export function resolveMapStyleUrl(value?: string): string {
  const style = value?.trim() || DEFAULT_MAP_STYLE_URL
  try {
    const url = new URL(style)
    if (url.protocol !== 'https:' || url.username || url.password) throw new Error()
    return url.href
  } catch {
    throw new Error('Map style must be a valid HTTPS URL without embedded credentials.')
  }
}

export function isMapCoordinate(position: LatLng): boolean {
  return Number.isFinite(position.lat) && Math.abs(position.lat) <= MAX_MERCATOR_LAT &&
    Number.isFinite(position.lng) && Math.abs(position.lng) <= 180
}

/** MapLibre expects longitude first, unlike the application's LatLng type. */
export function mapCoordinates(position: LatLng): [number, number] {
  if (!isMapCoordinate(position)) throw new Error('Location is outside the supported street-map coordinates.')
  return [position.lng, position.lat]
}

/** Bounds enclosing the search radius, used for the initial camera and radius changes. */
export function radiusBounds(center: LatLng, radiusM: number): [[number, number], [number, number]] {
  mapCoordinates(center)
  if (!Number.isFinite(radiusM) || radiusM <= 0) throw new Error('Search radius must be positive.')
  const angular = radiusM / EARTH_RADIUS_M
  const degrees = 180 / Math.PI
  const latitude = center.lat / degrees
  const deltaLat = angular * degrees
  const reachesPole = Math.abs(latitude) + angular >= Math.PI / 2
  const deltaLng = reachesPole ? 180 : Math.asin(Math.min(1, Math.sin(angular) / Math.cos(latitude))) * degrees
  return [
    [center.lng - deltaLng, Math.max(-MAX_MERCATOR_LAT, center.lat - deltaLat)],
    [center.lng + deltaLng, Math.min(MAX_MERCATOR_LAT, center.lat + deltaLat)],
  ]
}

/** A geographic circle matching the straight-line search distance, not a fixed pixel size. */
export function searchRadiusFeature(center: LatLng, radiusM: number): Feature<Polygon> {
  mapCoordinates(center)
  if (!Number.isFinite(radiusM) || radiusM <= 0) throw new Error('Search radius must be positive.')
  const toRad = Math.PI / 180
  const latitude = center.lat * toRad
  const angular = radiusM / EARTH_RADIUS_M
  const ring: [number, number][] = []
  for (let i = 0; i < SEARCH_RADIUS_SEGMENTS; i++) {
    // Counterclockwise exterior ring of destinations on the same spherical
    // Earth model as haversineM. Keep longitude continuous at the dateline.
    const bearing = -2 * Math.PI * i / SEARCH_RADIUS_SEGMENTS
    const sinLat = Math.sin(latitude) * Math.cos(angular) +
      Math.cos(latitude) * Math.sin(angular) * Math.cos(bearing)
    const lat = Math.asin(Math.max(-1, Math.min(1, sinLat)))
    const deltaLng = Math.atan2(
      Math.sin(bearing) * Math.sin(angular) * Math.cos(latitude),
      Math.cos(angular) - Math.sin(latitude) * Math.sin(lat),
    )
    ring.push([center.lng + deltaLng / toRad, lat / toRad])
  }
  ring.push([...ring[0]])
  return { type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [ring] } }
}
