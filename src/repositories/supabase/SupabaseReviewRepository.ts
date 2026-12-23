import type { LatLng, NewReviewInput, Review } from '@/types'
import { AppError } from '@/services/errors'
import { isGeographicCoordinate } from '@/services/geo'
import type { ReviewRepository } from '../types'
import { sharedRpc } from './rpc'

const normalize = (r: Review): Review => ({ ...r, comment: r.comment ?? undefined })

export class SupabaseReviewRepository implements ReviewRepository {
  async listByPlace(placeId: string): Promise<Review[]> {
    return (await sharedRpc<Review[]>('taevago_reviews', { place_uuid: placeId })).map(normalize)
  }

  async create(input: NewReviewInput, userLocation: LatLng): Promise<Review> {
    if (!isGeographicCoordinate(userLocation)) throw new AppError('INVALID_LOCATION')
    return normalize(await sharedRpc<Review>('taevago_create_review', {
      input, user_lat: userLocation.lat, user_lng: userLocation.lng,
    }, true))
  }
}
