import type { LatLng } from '@/types'

export const EARTH_RADIUS_M = 6371008.8
const toRad = (deg: number) => (deg * Math.PI) / 180

export function isGeographicCoordinate(point: LatLng | null | undefined): point is LatLng {
  return !!point && Number.isFinite(point.lat) && Math.abs(point.lat) <= 90 &&
    Number.isFinite(point.lng) && Math.abs(point.lng) <= 180
}

/** Great-circle distance in meters. */
export function haversineM(a: LatLng, b: LatLng): number {
  // Map radius polygons intentionally keep longitude continuous across the
  // dateline. Accept finite unwrapped longitudes here; validate stored pins separately.
  if (![a, b].every(p => Number.isFinite(p.lat) && Math.abs(p.lat) <= 90 && Number.isFinite(p.lng))) return NaN
  const dLat = toRad(b.lat - a.lat)
  const dLng = toRad(b.lng - a.lng)
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2
  return 2 * EARTH_RADIUS_M * Math.asin(Math.sqrt(Math.max(0, Math.min(1, h))))
}

/** Shift a point by dx meters east and dy meters north. */
export function offsetMeters(origin: LatLng, dxM: number, dyM: number): LatLng {
  return {
    lat: origin.lat + dyM / 110574,
    lng: origin.lng + dxM / (111320 * Math.cos(toRad(origin.lat))),
  }
}

/** Flat-earth east/north offset in meters from `from` to `to` (fine for a few km). */
export function deltaMeters(from: LatLng, to: LatLng): { dx: number; dy: number } {
  return {
    dx: (to.lng - from.lng) * 111320 * Math.cos(toRad(from.lat)),
    dy: (to.lat - from.lat) * 110574,
  }
}

export function formatDistance(m: number): string {
  if (!Number.isFinite(m) || m < 0) return 'Distance unavailable'
  if (m === 0) return '0 m'
  if (m < 10) return 'Under 10 m'
  if (m < 1000) return `${Math.round(m / 10) * 10} m`
  return `${(m / 1000).toFixed(1)} km`
}
