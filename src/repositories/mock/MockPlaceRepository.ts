import {
  CONFIRMATIONS_TO_GO_LIVE, DUPLICATE_RADIUS_M, MAX_NEW_PLACES_PER_DAY, POINTS,
} from '@/constants/rules'
import { AppError } from '@/services/errors'
import { assertContributionProximity } from '@/services/contributionPin'
import { toPlaceView } from '@/services/placeView'
import { isGeographicCoordinate } from '@/services/geo'
import { isScheduledOpen } from '@/services/time'
import { featureVerdict } from '@/services/scoring'
import { nameSimilarity } from '@/services/text'
import type { LatLng, NearbyQuery, NewPlaceInput, Place, PlaceDetailView, PlaceView } from '@/types'
import type { PlaceRepository } from '../types'
import { clone, delay, mockConfig, newId } from './config'
import { getDb, saveDb } from './db'
import { requireRepositoryAccess, assertRepositoryOwner } from '../access'

export function assertNear(user: LatLng, target: LatLng): void {
  assertContributionProximity(user, target, mockConfig.bypassProximity)
}

/** A pending place goes live once enough different people confirmed it. */
export function maybeGoLive(place: Place): void {
  if (place.status === 'pending' && place.confirmedBy.length >= CONFIRMATIONS_TO_GO_LIVE) place.status = 'live'
}

export class MockPlaceRepository implements PlaceRepository {
  async getNearby({ origin, radiusM, filters, sort }: NearbyQuery): Promise<PlaceView[]> {
    const owner = requireRepositoryAccess()
    await delay()
    assertRepositoryOwner(owner)
    const now = new Date()
    const list = getDb(owner)
      .places.filter((p) => (p.status === 'live' || p.status === 'pending') && isGeographicCoordinate(p.location))
      .map((p) => toPlaceView(p, origin, now))
      .filter((p) => p.distanceM <= radiusM)
      .filter((p) => !filters.openNow || isScheduledOpen(p.availability))
      .filter((p) => !filters.freeOnly || p.access === 'free')
      .filter((p) => filters.features.every((f) => featureVerdict(p.features[f]) === 'yes'))
      .filter((p) => p.score >= filters.minScore)
    return sort === 'rating'
      ? list.sort((a, b) => b.score - a.score || a.distanceM - b.distanceM)
      : list.sort((a, b) => a.distanceM - b.distanceM)
  }

  async getById(id: string, origin: LatLng | null): Promise<PlaceDetailView> {
    const owner = requireRepositoryAccess()
    await delay()
    assertRepositoryOwner(owner)
    const place = getDb(owner).places.find((p) => p.id === id)
    if (!place) throw new AppError('NOT_FOUND')
    return toPlaceView(place, origin)
  }

  async findPossibleDuplicates(location: LatLng, name: string): Promise<PlaceView[]> {
    const owner = requireRepositoryAccess()
    await delay()
    assertRepositoryOwner(owner)
    return getDb(owner)
      .places.filter((p) => p.status !== 'hidden')
      .map((p) => toPlaceView(p, location))
      .filter((p) => p.distanceM <= DUPLICATE_RADIUS_M && (p.distanceM <= 20 || nameSimilarity(p.name, name) >= 0.3))
      .sort((a, b) => a.distanceM - b.distanceM)
  }

  async create(input: NewPlaceInput, userLocation: LatLng): Promise<PlaceView> {
    const owner = requireRepositoryAccess()
    await delay()
    assertRepositoryOwner(owner)
    const db = getDb(owner)
    assertNear(userLocation, input.location)

    const dayAgo = Date.now() - 86_400_000
    const today = db.places.filter((p) => p.createdBy === (owner ?? 'u_me') && new Date(p.createdAt).getTime() > dayAgo).length
    if (today >= MAX_NEW_PLACES_PER_DAY) throw new AppError('RATE_LIMIT')

    if (!input.notDuplicate) {
      const dupes = await this.findPossibleDuplicates(input.location, input.name)
      assertRepositoryOwner(owner)
      if (dupes.length) throw new AppError('DUPLICATE')
    }

    // Re-read after the nested async duplicate check; no writes to a detached DB.
    assertRepositoryOwner(owner)
    const currentDb = getDb(owner)
    const now = new Date().toISOString()
    const trusted = currentDb.me.trustLevel !== 'newcomer'
    const place: Place = {
      id: newId('p'),
      name: input.name.trim(),
      type: input.type,
      access: input.access,
      location: input.location,
      locationHint: input.locationHint?.trim() || undefined,
      pricePhp: input.access === 'paid' ? input.pricePhp : undefined,
      hours: null,
      status: trusted ? 'live' : 'pending',
      source: 'user',
      // The creator's own tick marks count as the first votes
      features: Object.fromEntries(input.features.map((f) => [f, { yes: 1, total: 1 }])),
      ratingAvg: 0,
      ratingCount: 0,
      createdBy: (owner ?? 'u_me'),
      confirmedBy: [],
      lastConfirmedAt: null,
      createdAt: now,
    }
    currentDb.places.push(place)
    currentDb.me.points += POINTS.place
    currentDb.me.contributions.places++
    saveDb(owner)
    return toPlaceView(place, userLocation)
  }

  async confirm(placeId: string, userLocation: LatLng): Promise<PlaceView> {
    const owner = requireRepositoryAccess()
    await delay()
    assertRepositoryOwner(owner)
    const db = getDb(owner)
    const place = db.places.find((p) => p.id === placeId)
    if (!place) throw new AppError('NOT_FOUND')
    assertNear(userLocation, place.location)
    if (place.createdBy === (owner ?? 'u_me')) throw new AppError('OWN_PLACE')
    if (place.confirmedBy.includes((owner ?? 'u_me'))) throw new AppError('ALREADY_CONFIRMED')

    place.confirmedBy.push((owner ?? 'u_me'))
    place.lastConfirmedAt = new Date().toISOString()
    maybeGoLive(place)
    db.me.points += POINTS.confirmation
    db.me.contributions.confirmations++
    saveDb(owner)
    return toPlaceView(place, userLocation)
  }
}
