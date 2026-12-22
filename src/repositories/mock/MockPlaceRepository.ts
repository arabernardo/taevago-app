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
import { ME, clone, delay, mockConfig, newId } from './config'
import { getDb, saveDb } from './db'

export function assertNear(user: LatLng, target: LatLng): void {
  assertContributionProximity(user, target, mockConfig.bypassProximity)
}

/** A pending place goes live once enough different people confirmed it. */
export function maybeGoLive(place: Place): void {
  if (place.status === 'pending' && place.confirmedBy.length >= CONFIRMATIONS_TO_GO_LIVE) place.status = 'live'
}

export class MockPlaceRepository implements PlaceRepository {
  async getNearby({ origin, radiusM, filters, sort }: NearbyQuery): Promise<PlaceView[]> {
    await delay()
    const now = new Date()
    const list = getDb()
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
    await delay()
    const place = getDb().places.find((p) => p.id === id)
    if (!place) throw new AppError('NOT_FOUND')
    return toPlaceView(place, origin)
  }

  async findPossibleDuplicates(location: LatLng, name: string): Promise<PlaceView[]> {
    await delay()
    return getDb()
      .places.filter((p) => p.status !== 'hidden')
      .map((p) => toPlaceView(p, location))
      .filter((p) => p.distanceM <= DUPLICATE_RADIUS_M && (p.distanceM <= 20 || nameSimilarity(p.name, name) >= 0.3))
      .sort((a, b) => a.distanceM - b.distanceM)
  }

  async create(input: NewPlaceInput, userLocation: LatLng): Promise<PlaceView> {
    await delay()
    const db = getDb()
    assertNear(userLocation, input.location)

    const dayAgo = Date.now() - 86_400_000
    const today = db.places.filter((p) => p.createdBy === ME.id && new Date(p.createdAt).getTime() > dayAgo).length
    if (today >= MAX_NEW_PLACES_PER_DAY) throw new AppError('RATE_LIMIT')

    if (!input.notDuplicate) {
      const dupes = await this.findPossibleDuplicates(input.location, input.name)
      if (dupes.length) throw new AppError('DUPLICATE')
    }

    const now = new Date().toISOString()
    const trusted = db.me.trustLevel !== 'newcomer'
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
      createdBy: ME.id,
      confirmedBy: [],
      lastConfirmedAt: null,
      createdAt: now,
    }
    db.places.push(place)
    db.me.points += POINTS.place
    db.me.contributions.places++
    saveDb()
    return toPlaceView(place, userLocation)
  }

  async confirm(placeId: string, userLocation: LatLng): Promise<PlaceView> {
    await delay()
    const db = getDb()
    const place = db.places.find((p) => p.id === placeId)
    if (!place) throw new AppError('NOT_FOUND')
    assertNear(userLocation, place.location)
    if (place.createdBy === ME.id) throw new AppError('OWN_PLACE')
    if (place.confirmedBy.includes(ME.id)) throw new AppError('ALREADY_CONFIRMED')

    place.confirmedBy.push(ME.id)
    place.lastConfirmedAt = new Date().toISOString()
    maybeGoLive(place)
    db.me.points += POINTS.confirmation
    db.me.contributions.confirmations++
    saveDb()
    return toPlaceView(place, userLocation)
  }
}
