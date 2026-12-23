import { beforeEach, describe, expect, it, vi } from 'vitest'
import { installRepositoryAccess } from '../access'
import { SupabasePlaceRepository } from './SupabasePlaceRepository'
import { SupabaseProfileRepository } from './SupabaseProfileRepository'
import { SupabaseReviewRepository } from './SupabaseReviewRepository'
import { SupabaseReportRepository } from './SupabaseReportRepository'
import type { Place } from '@/types'

const rpc = vi.hoisted(() => vi.fn())
vi.mock('@/services/supabase', () => ({ getSupabaseClient: () => ({ rpc }) }))
const origin = { lat: 14.6, lng: 121.1 }
const place: Place = {
  id: 'place-a', name: 'CR A', type: 'public', access: 'free', location: origin,
  hours: null, status: 'pending', source: 'user', features: {}, ratingAvg: 0, ratingCount: 0,
  createdBy: 'a', confirmedBy: [], lastConfirmedAt: null, createdAt: '2026-12-23T00:00:00Z',
}
let user: string | null
beforeEach(() => {
  user = 'b'
  installRepositoryAccess(() => user)
  rpc.mockReset()
})
describe('D1 shared repository adapters', () => {
  it('reads another user’s place; applies existing view and filter rules', async () => {
    rpc.mockResolvedValue({ data: [place, { ...place, id: 'paid', access: 'paid' }], error: null })
    const list = await new SupabasePlaceRepository().getNearby({
      origin, radiusM: 500, filters: { openNow: false, freeOnly: true, features: [], minScore: 0 }, sort: 'distance',
    })
    expect(list).toHaveLength(1)
    expect(list[0]).toMatchObject({ createdBy: 'a', distanceM: 0, confirmationsNeeded: 2 })
    expect(rpc).toHaveBeenCalledWith('taevago_nearby', { origin_lat: origin.lat, origin_lng: origin.lng, radius_m: 500 })
  })
  it('an empty shared result stays empty; no seed fallback', async () => {
    rpc.mockResolvedValue({ data: [], error: null })
    expect(await new SupabasePlaceRepository().findPossibleDuplicates(origin, 'CR')).toEqual([])
  })
  it('maps details and preserves unknown distance', async () => {
    rpc.mockResolvedValue({ data: place, error: null })
    expect(await new SupabasePlaceRepository().getById(place.id, null)).toMatchObject({ distanceM: null })
  })
  it('refuses to read without a verified account', async () => {
    user = null
    await expect(new SupabasePlaceRepository().getById(place.id, null)).rejects.toThrow('verified account')
    expect(rpc).not.toHaveBeenCalled()
  })
  it('rejects account changes while reading', async () => {
    rpc.mockImplementation(async () => { user = 'c'; return { data: place, error: null } })
    await expect(new SupabasePlaceRepository().getById(place.id, null)).rejects.toThrow('Account changed')
  })
  it('propagates a shared database failure instead of returning sample data', async () => {
    rpc.mockResolvedValue({ error: { message: 'broken' }, data: null })
    await expect(new SupabasePlaceRepository().getById(place.id, null)).rejects.toThrow('Shared database request failed')
  })
  it('does not claim a successful write when D1 denies execution', async () => {
    rpc.mockResolvedValue({ error: { code: '42501', message: 'permission denied' }, data: null })
    await expect(new SupabasePlaceRepository().confirm(place.id, origin)).rejects.toMatchObject({ code: 'SHARED_READ_ONLY' })
    await expect(new SupabaseReviewRepository().create({ placeId: place.id, stars: 5, featureVotes: {} }, origin)).rejects.toMatchObject({ code: 'SHARED_READ_ONLY' })
    await expect(new SupabaseReportRepository().create({ targetType: 'place', targetId: place.id, reason: 'closed' })).rejects.toMatchObject({ code: 'SHARED_READ_ONLY' })
    await expect(new SupabasePlaceRepository().create({ name: 'CR B', type: 'public', access: 'free', features: [], location: origin }, origin)).rejects.toMatchObject({ code: 'SHARED_READ_ONLY' })
  })
  it('does not pass an author or rating total when creating a place', async () => {
    rpc.mockResolvedValue({ data: place, error: null })
    const input = { name: 'CR B', type: 'public' as const, access: 'free' as const, features: [], location: origin }
    await new SupabasePlaceRepository().create(input, origin)
    expect(rpc).toHaveBeenCalledWith('taevago_create_place', { input, user_lat: origin.lat, user_lng: origin.lng })
  })
  it('rejects a profile belonging to another user', async () => {
    rpc.mockResolvedValue({ data: { id: 'a' }, error: null })
    await expect(new SupabaseProfileRepository().getMe()).rejects.toThrow('Account changed')
  })
  it('uses the shared review read endpoint', async () => {
    rpc.mockResolvedValue({ data: [], error: null })
    expect(await new SupabaseReviewRepository().listByPlace(place.id)).toEqual([])
    expect(rpc).toHaveBeenCalledWith('taevago_reviews', { place_uuid: place.id })
  })
})
