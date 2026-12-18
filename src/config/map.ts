import type { LatLng } from '@/types'

/** Public tile style; no account, API key or paid routing service is required. */
export const DEFAULT_MAP_STYLE_URL = 'https://tiles.openfreemap.org/styles/liberty'
export const MAP_LOAD_TIMEOUT_MS = 20_000
const MAX_MERCATOR_LAT = 85.051129
const EARTH_RADIUS_M = 6_371_008.8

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
