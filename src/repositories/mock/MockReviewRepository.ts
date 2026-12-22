import { POINTS, REVIEW_COOLDOWN_DAYS } from '@/constants/rules'
import { AppError } from '@/services/errors'
import type { FeatureKey, LatLng, NewReviewInput, Review } from '@/types'
import type { ReviewRepository } from '../types'
import { clone, delay, newId } from './config'
import { getDb, saveDb } from './db'
import { requireRepositoryAccess, assertRepositoryOwner } from '../access'
import { assertNear, maybeGoLive } from './MockPlaceRepository'

export class MockReviewRepository implements ReviewRepository {
  async listByPlace(placeId: string): Promise<Review[]> {
    const owner = requireRepositoryAccess()
    await delay()
    assertRepositoryOwner(owner)
    return clone(getDb(owner).reviews.filter((r) => r.placeId === placeId).sort((a, b) => b.createdAt.localeCompare(a.createdAt)))
  }

  async create(input: NewReviewInput, userLocation: LatLng): Promise<Review> {
    const owner = requireRepositoryAccess()
    await delay()
    assertRepositoryOwner(owner)
    const db = getDb(owner)
    const place = db.places.find((p) => p.id === input.placeId)
    if (!place) throw new AppError('NOT_FOUND')
    assertNear(userLocation, place.location)

    const cutoff = Date.now() - REVIEW_COOLDOWN_DAYS * 86_400_000
    if (db.reviews.some((r) => r.placeId === place.id && r.userId === (owner ?? 'u_me') && new Date(r.createdAt).getTime() > cutoff)) {
      throw new AppError('ALREADY_REVIEWED')
    }

    const review: Review = {
      id: newId('r'),
      placeId: place.id,
      userId: (owner ?? 'u_me'),
      userName: 'You',
      stars: input.stars,
      comment: input.comment?.trim() || undefined,
      featureVotes: input.featureVotes,
      createdAt: new Date().toISOString(),
    }
    db.reviews.push(review)

    // In the real backend a trigger updates these stats. Never let the app write them directly.
    place.ratingAvg = (place.ratingAvg * place.ratingCount + input.stars) / (place.ratingCount + 1)
    place.ratingCount++
    for (const [k, vote] of Object.entries(input.featureVotes) as [FeatureKey, boolean][]) {
      const stat = place.features[k] ?? { yes: 0, total: 0 }
      stat.total++
      if (vote) stat.yes++
      place.features[k] = stat
    }
    place.lastConfirmedAt = review.createdAt
    if (place.createdBy !== (owner ?? 'u_me') && !place.confirmedBy.includes((owner ?? 'u_me'))) place.confirmedBy.push((owner ?? 'u_me'))
    maybeGoLive(place)

    db.me.points += POINTS.review
    db.me.contributions.reviews++
    saveDb(owner)
    return clone(review)
  }
}
