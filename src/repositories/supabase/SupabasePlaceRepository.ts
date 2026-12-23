import { DUPLICATE_RADIUS_M } from '@/constants/rules'
import { AppError } from '@/services/errors'
import { isGeographicCoordinate } from '@/services/geo'
import { toPlaceView } from '@/services/placeView'
import { featureVerdict } from '@/services/scoring'
import { isScheduledOpen } from '@/services/time'
import type { LatLng, NearbyQuery, NewPlaceInput, Place, PlaceDetailView, PlaceView } from '@/types'
import type { PlaceRepository } from '../types'
import { sharedRpc } from './rpc'

function validatePoint(point: LatLng) {
  if (!isGeographicCoordinate(point)) throw new AppError('INVALID_LOCATION')
}

function normalizePlace(p: Place): Place {
  validatePoint(p.location)
  return { ...p, locationHint: p.locationHint ?? undefined, pricePhp: p.pricePhp ?? undefined }
}

async function nearby(origin: LatLng, radiusM: number): Promise<PlaceView[]> {
  validatePoint(origin)
  const rows = await sharedRpc<Place[]>('taevago_nearby', {
    origin_lat: origin.lat, origin_lng: origin.lng, radius_m: radiusM,
  })
  return rows.map(p => toPlaceView(normalizePlace(p), origin))
}

export class SupabasePlaceRepository implements PlaceRepository {
  async getNearby({ origin, radiusM, filters, sort }: NearbyQuery): Promise<PlaceView[]> {
    const places = (await nearby(origin, radiusM))
      .filter(p => (p.status === 'pending' || p.status === 'live') && p.distanceM <= radiusM)
      .filter(p => !filters.openNow || isScheduledOpen(p.availability))
      .filter(p => !filters.freeOnly || p.access === 'free')
      .filter(p => filters.features.every(f => featureVerdict(p.features[f]) === 'yes'))
      .filter(p => p.score >= filters.minScore)
    return sort === 'rating'
      ? places.sort((a, b) => b.score - a.score || a.distanceM - b.distanceM)
      : places.sort((a, b) => a.distanceM - b.distanceM)
  }

  async getById(id: string, origin: LatLng | null): Promise<PlaceDetailView> {
    if (origin) validatePoint(origin)
    const place = await sharedRpc<Place>('taevago_place', { place_uuid: id })
    return toPlaceView(normalizePlace(place), origin)
  }

  async findPossibleDuplicates(location: LatLng, _name: string): Promise<PlaceView[]> {
    // Match the server duplicate check, including visible closed restrooms.
    validatePoint(location)
    const rows = await sharedRpc<Place[]>('taevago_duplicates', { origin_lat: location.lat, origin_lng: location.lng })
    return rows.map(p => toPlaceView(normalizePlace(p), location))
      .filter(p => p.distanceM <= DUPLICATE_RADIUS_M).sort((a, b) => a.distanceM - b.distanceM)
  }

  async create(input: NewPlaceInput, userLocation: LatLng): Promise<PlaceView> {
    validatePoint(input.location)
    validatePoint(userLocation)
    const place = await sharedRpc<Place>('taevago_create_place', {
      input, user_lat: userLocation.lat, user_lng: userLocation.lng,
    }, true)
    return toPlaceView(normalizePlace(place), userLocation)
  }

  async confirm(placeId: string, userLocation: LatLng): Promise<PlaceView> {
    validatePoint(userLocation)
    const place = await sharedRpc<Place>('taevago_confirm', {
      place_uuid: placeId, user_lat: userLocation.lat, user_lng: userLocation.lng,
    }, true)
    return toPlaceView(normalizePlace(place), userLocation)
  }
}
