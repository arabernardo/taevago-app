import { EMERGENCY_RADIUS_M, EMERGENCY_RESULT_LIMIT, STALE_CONFIRMATION_DAYS } from '@/constants/rules'
import type { AccessType, LatLng, PlaceView } from '@/types'
import { isGeographicCoordinate } from './geo'
import { availabilityAt, confirmedAt } from './time'

const ACCESS_PENALTY_M: Record<AccessType, number> = {
  free: 0,
  paid: 50,
  needs_key: 100,
  customers_only: 150,
}

export interface EmergencyResult {
  origin: LatLng
  places: PlaceView[]
}

export function matchesEmergencyOrigin(result: EmergencyResult | undefined, origin: LatLng | null): result is EmergencyResult {
  return !!result && isGeographicCoordinate(origin) && result.origin.lat === origin.lat && result.origin.lng === origin.lng
}

/** Internal ranking score only; never display these penalties as actual distance or walking time. */
export function emergencyCost(p: PlaceView, now = new Date()): number {
  let cost = p.distanceM + (ACCESS_PENALTY_M[p.access] ?? 150)
  if (p.status === 'pending') cost += 100
  if (p.ratingCount >= 3 && p.score < 3) cost += 150
  const stamp = confirmedAt(p, now)
  if (!stamp || now.getTime() - Date.parse(stamp) >= STALE_CONFIRMATION_DAYS * 86_400_000) cost += 150
  return cost
}

function availabilityPriority(p: PlaceView, now: Date): number {
  const state = availabilityAt(p, now).state
  if (state === 'scheduled_open') return 0
  if (state === 'closing_soon') return 1
  if (state === 'unknown') return 2
  return Infinity
}

/** Prefer scheduled-open, then closing-soon, then explicitly unknown candidates.
 * Reported/scheduled closed and invalid locations never qualify.
 */
export function rankForEmergency(places: PlaceView[], limit = EMERGENCY_RESULT_LIMIT, now = new Date()): PlaceView[] {
  const ranked = places
    .filter(p => isGeographicCoordinate(p.location) && Number.isFinite(p.distanceM) &&
      p.distanceM >= 0 && p.distanceM <= EMERGENCY_RADIUS_M)
    .map(place => ({ place, priority: availabilityPriority(place, now), cost: emergencyCost(place, now) }))
    .filter(item => Number.isFinite(item.priority))
    .sort((a, b) => a.priority - b.priority || a.cost - b.cost ||
      a.place.distanceM - b.place.distanceM || a.place.id.localeCompare(b.place.id))
  const seen = new Set<string>()
  return ranked.map(item => item.place).filter(place => {
    if (seen.has(place.id)) return false
    seen.add(place.id)
    return true
  }).slice(0, Math.max(0, limit))
}
