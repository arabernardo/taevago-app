import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { NewPlaceInput } from '@/types'
import { MOCK_ORIGIN } from '@/services/location'
import { offsetMeters } from '@/services/geo'
import { defaultFilters } from '@/stores/filters'
import { mockConfig } from './config'
import { getDb, resetDb } from './db'
import { isScheduledOpen } from '@/services/time'
import { MockPlaceRepository } from './MockPlaceRepository'
import { MockReviewRepository } from './MockReviewRepository'

const places = new MockPlaceRepository()
const reviews = new MockReviewRepository()

beforeEach(() => {
  mockConfig.delayMs = 0
  mockConfig.bypassProximity = false
  resetDb()
})

afterEach(() => vi.useRealTimers())

describe('MockPlaceRepository', () => {
  it('includes unknown hours without filters, but Open now excludes them and scheduled closures', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-12-18T01:00:00Z'))
    const every = await places.getNearby({ origin: MOCK_ORIGIN, radiusM: 2000, filters: defaultFilters(), sort: 'distance' })
    expect(every.find(p => p.id === 'p9')?.availability.state).toBe('unknown')
    expect(every.find(p => p.id === 'p1')?.availability.state).toBe('scheduled_closed')
    const filtered = await places.getNearby({ origin: MOCK_ORIGIN, radiusM: 2000,
      filters: { ...defaultFilters(), openNow: true }, sort: 'distance' })
    expect(filtered.some(p => p.id === 'p7')).toBe(true)
    expect(filtered.some(p => p.id === 'p9' || p.id === 'p1')).toBe(false)
    expect(filtered.every(p => isScheduledOpen(p.availability))).toBe(true)
  })

  it('preserves persisted legacy null hours as unknown and does not reinterpret them as 24/7', async () => {
    const old = getDb().places.find(p => p.id === 'p7')!
    old.hours = null
    const detail = await places.getById('p7', null)
    expect(detail.availability.state).toBe('unknown')
    expect(detail.hours).toBeNull()
  })

  it('returns nearby places sorted by distance and hides closed ones', async () => {
    const list = await places.getNearby({ origin: MOCK_ORIGIN, radiusM: 2000, filters: defaultFilters(), sort: 'distance' })
    expect(list.length).toBeGreaterThan(5)
    expect(list.some((p) => p.status === 'closed')).toBe(false)
    for (let i = 1; i < list.length; i++) expect(list[i].distanceM).toBeGreaterThanOrEqual(list[i - 1].distanceM)
  })

  it('allows details without GPS and does not invent a distance', async () => {
    const detail = await places.getById('p1', null)
    expect(detail.id).toBe('p1')
    expect(detail.distanceM).toBeNull()
  })

  it('filters by feature and free', async () => {
    const list = await places.getNearby({
      origin: MOCK_ORIGIN, radiusM: 2000, sort: 'distance',
      filters: { ...defaultFilters(), features: ['bidet'], freeOnly: true },
    })
    expect(list.length).toBeGreaterThan(0)
    expect(list.every((p) => p.access === 'free' && (p.features.bidet?.yes ?? 0) > 0)).toBe(true)
  })

  it('rejects a new place that duplicates a nearby one, and accepts it as pending when confirmed as new', async () => {
    const input: NewPlaceInput = { name: 'Plaza Mayor Mall CR', type: 'mall', access: 'free', features: [], location: offsetMeters(MOCK_ORIGIN, 62, 41) }
    await expect(places.create({ ...input }, input.location)).rejects.toMatchObject({ code: 'DUPLICATE' })
    const created = await places.create({ ...input, notDuplicate: true }, input.location)
    expect(created.status).toBe('pending')
    expect(created.availability.state).toBe('unknown')
    expect(created.lastConfirmedAt).toBeNull()
  })

  it('stores the confirmed restroom pin separately from GPS and rejects a far pin even when marked as new', async () => {
    const target = offsetMeters(MOCK_ORIGIN, 80, 0)
    const input: NewPlaceInput = { name: 'New mapped CR', type: 'public', access: 'free', features: [],
      location: target, notDuplicate: true }
    const created = await places.create(input, MOCK_ORIGIN)
    expect(created.location).toEqual(target)
    expect(created.distanceM).toBeGreaterThan(70)
    await expect(places.create({ ...input, location: offsetMeters(MOCK_ORIGIN, 200, 0) }, MOCK_ORIGIN))
      .rejects.toMatchObject({ code: 'TOO_FAR' })
  })

  it('rejects invalid coordinates even with the development proximity bypass enabled', async () => {
    mockConfig.bypassProximity = true
    const input: NewPlaceInput = { name: 'Invalid CR', type: 'public', access: 'free', features: [],
      location: { lat: NaN, lng: 121 }, notDuplicate: true }
    await expect(places.create(input, MOCK_ORIGIN)).rejects.toMatchObject({ code: 'INVALID_LOCATION' })
    await expect(places.create({ ...input, location: MOCK_ORIGIN }, { lat: 14, lng: 181 }))
      .rejects.toMatchObject({ code: 'INVALID_LOCATION' })
  })

  it('enforces the proximity rule when it is not bypassed', async () => {
    const far = offsetMeters(MOCK_ORIGIN, 1500, 0)
    await expect(places.confirm('p1', far)).rejects.toMatchObject({ code: 'TOO_FAR' })
  })

  it('a pending place goes live after 2 confirmations', async () => {
    mockConfig.bypassProximity = true
    const before = await places.getById('p9', MOCK_ORIGIN) // already has 1 confirmation
    expect(before.confirmationsNeeded).toBe(1)
    const after = await places.confirm('p9', MOCK_ORIGIN)
    expect(after.status).toBe('live')
  })
})

describe('MockReviewRepository', () => {
  it('updates stats and blocks a second review within the cooldown', async () => {
    mockConfig.bypassProximity = true
    const before = await places.getById('p2', MOCK_ORIGIN)
    await reviews.create({ placeId: 'p2', stars: 5, featureVotes: { bidet: true } }, MOCK_ORIGIN)
    const after = await places.getById('p2', MOCK_ORIGIN)
    expect(after.ratingCount).toBe(before.ratingCount + 1)
    expect(after.features.bidet?.total).toBe((before.features.bidet?.total ?? 0) + 1)
    await expect(reviews.create({ placeId: 'p2', stars: 1, featureVotes: {} }, MOCK_ORIGIN)).rejects.toMatchObject({ code: 'ALREADY_REVIEWED' })
  })
})
