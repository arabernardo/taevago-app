import type { AccessType, PlaceView } from '@/types'

const ACCESS_PENALTY_M: Record<AccessType, number> = {
  free: 0,
  paid: 50,
  needs_key: 100,
  customers_only: 150,
}

/**
 * "Effective distance" used by Emergency mode: the real distance plus a penalty for
 * places that are harder to get into, unverified, or poorly rated.
 */
export function emergencyCost(p: PlaceView): number {
  let cost = p.distanceM + ACCESS_PENALTY_M[p.access]
  if (p.status === 'pending') cost += 100
  if (p.ratingCount >= 3 && p.score < 3) cost += 150
  return cost
}

export function rankForEmergency(places: PlaceView[], limit = 5): PlaceView[] {
  return places
    .filter((p) => p.isOpen && (p.status === 'live' || p.status === 'pending'))
    .sort((a, b) => emergencyCost(a) - emergencyCost(b))
    .slice(0, limit)
}
