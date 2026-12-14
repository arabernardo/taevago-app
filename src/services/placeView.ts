import { CONFIRMATIONS_TO_GO_LIVE } from '@/constants/rules'
import type { LatLng, Place, PlaceView } from '@/types'
import { haversineM } from './geo'
import { bayesianScore } from './scoring'
import { isOpenNow } from './time'

export function toPlaceView(p: Place, origin: LatLng, now: Date = new Date()): PlaceView {
  return {
    // copy so callers (and the query cache) never share references with the data source
    ...(JSON.parse(JSON.stringify(p)) as Place),
    distanceM: Math.round(haversineM(origin, p.location)),
    score: bayesianScore(p.ratingAvg, p.ratingCount),
    isOpen: isOpenNow(p.hours, now),
    confirmationsNeeded: p.status === 'pending' ? Math.max(0, CONFIRMATIONS_TO_GO_LIVE - p.confirmedBy.length) : 0,
  }
}
