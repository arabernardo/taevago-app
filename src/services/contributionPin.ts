import { MAX_CONTRIBUTE_DISTANCE_M } from '@/constants/rules'
import { appEnvironment } from '@/config/environment'
import { AppError } from '@/services/errors'
import { haversineM } from '@/services/geo'
import type { LatLng, NewPlaceInput, PlaceView } from '@/types'

export function isGeographicCoordinate(point: LatLng | null | undefined): point is LatLng {
  return !!point && Number.isFinite(point.lat) && Math.abs(point.lat) <= 90 &&
    Number.isFinite(point.lng) && Math.abs(point.lng) <= 180
}

export function samePosition(a: LatLng | null | undefined, b: LatLng | null | undefined): boolean {
  return !!a && !!b && a.lat === b.lat && a.lng === b.lng
}

/** Keep the reported GPS fix and the proposed place separate, including in development. */
export function assertContributionProximity(user: LatLng, target: LatLng, bypass = false) {
  if (!isGeographicCoordinate(user) || !isGeographicCoordinate(target)) throw new AppError('INVALID_LOCATION')
  if (!(appEnvironment.allowDevTools && bypass) && haversineM(user, target) > MAX_CONTRIBUTE_DISTANCE_M) {
    throw new AppError('TOO_FAR')
  }
}

export interface DuplicateResult {
  pin: LatLng
  name: string
  places: PlaceView[]
}

export function matchesDuplicateCheck(result: DuplicateResult | undefined, pin: LatLng | null, name: string) {
  return !!result && samePosition(result.pin, pin) && result.name === name.trim()
}

/** Snapshot both positions and bind any duplicate override to the reviewed name/pin. */
export function preparePlaceSubmission(
  values: Omit<NewPlaceInput, 'location' | 'notDuplicate'>,
  userPosition: LatLng,
  target: LatLng | null,
  check: DuplicateResult | undefined,
  checkReady: boolean,
  acknowledged: boolean,
  bypass: boolean,
) {
  if (!target) throw new AppError('INVALID_LOCATION')
  assertContributionProximity(userPosition, target, bypass)
  if (!checkReady || !check || !matchesDuplicateCheck(check, target, values.name) ||
      (check.places.length > 0 && !acknowledged)) throw new AppError('DUPLICATE_CHECK')
  return {
    input: { ...values, location: { ...target }, notDuplicate: check.places.length > 0 && acknowledged },
    userLocation: { ...userPosition },
  }
}
