import { CONFIRMATIONS_TO_GO_LIVE } from '@/constants/rules'
import type { LatLng, Place, PlaceDetailView, PlaceView } from '@/types'
import { haversineM } from './geo'
import { bayesianScore } from './scoring'
import { availabilityAt } from './time'

export function toPlaceView(p: Place, origin: LatLng, now?: Date): PlaceView
export function toPlaceView(p: Place, origin: LatLng | null, now?: Date): PlaceDetailView
export function toPlaceView(p: Place, origin: LatLng | null, now: Date = new Date()): PlaceDetailView {
  return {
    // copy so callers (and the query cache) never share references with the data source
    ...(JSON.parse(JSON.stringify(p)) as Place),
    distanceM: origin ? Math.round(haversineM(origin, p.location)) : null,
    score: bayesianScore(p.ratingAvg, p.ratingCount),
    availability: availabilityAt(p, now),
    confirmationsNeeded: p.status === 'pending' ? Math.max(0, CONFIRMATIONS_TO_GO_LIVE - (p.confirmationCount ?? p.confirmedBy.length)) : 0,
  }
}
