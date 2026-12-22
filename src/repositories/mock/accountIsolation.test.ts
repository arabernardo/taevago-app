import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { installRepositoryAccess } from '../access'
import { accountDbKey, clearMockMemory, getDb, resetDb } from './db'
import { MockPlaceRepository } from './MockPlaceRepository'
import { MockReviewRepository } from './MockReviewRepository'
import { MockReportRepository } from './MockOthers'
import { mockConfig } from './config'
import { MOCK_ORIGIN } from '@/services/location'

let owner: string | null
const places = new MockPlaceRepository()
const reviews = new MockReviewRepository()
const reports = new MockReportRepository()
beforeEach(() => { localStorage.clear(); clearMockMemory(); owner = 'account-a'; installRepositoryAccess(() => owner); mockConfig.delayMs = 0 })
afterEach(() => { clearMockMemory(); localStorage.clear() })
describe('account-specific local demo data', () => {
  it('starts at zero and never adopts legacy data', () => {
    resetDb()
    expect(getDb().me.points).toBe(20)
    expect(getDb('account-a').me.points).toBe(0)
    expect(getDb('account-a').me.contributions.reviews).toBe(0)
    expect(getDb('account-a').places.length).toBeGreaterThan(0)
  })
  it('isolates places, reviews, reports and points across accounts and reload', async () => {
    const place = await places.create({ name: 'Private A CR', type: 'public', access: 'free', features: [], location: MOCK_ORIGIN, notDuplicate: true }, MOCK_ORIGIN)
    await reviews.create({ placeId: place.id, stars: 5, featureVotes: {} }, MOCK_ORIGIN)
    await reports.create({ targetType: 'place', targetId: place.id, reason: 'dirty' })
    expect(getDb('account-a').me.points).toBeGreaterThan(0)
    expect(getDb('account-a').reports[0].reporterId).toBe('account-a')
    owner = 'account-b'; clearMockMemory()
    await expect(places.getById(place.id, null)).rejects.toThrow()
    expect(getDb('account-b').me.points).toBe(0)
    expect(getDb('account-b').reviews.some(r => r.userId === 'account-a')).toBe(false)
    expect(getDb('account-b').reports).toEqual([])
    owner = 'account-a'; clearMockMemory()
    expect((await places.getById(place.id, null)).createdBy).toBe('account-a')
    expect(getDb('account-a').reports).toHaveLength(1)
  })
  it('rejects a delayed write after switching accounts', async () => {
    const pending = reports.create({ targetType: 'place', targetId: 'p1', reason: 'dirty' })
    owner = 'account-b'
    await expect(pending).rejects.toThrow('Account changed')
    expect(getDb('account-b').reports).toEqual([])
    expect(localStorage.getItem(accountDbKey('account-a'))).toBeNull()
  })
  it('reset affects only the selected account', () => {
    resetDb('account-a')
    const original = localStorage.getItem(accountDbKey('account-a'))
    resetDb('account-b')
    expect(localStorage.getItem(accountDbKey('account-a'))).toBe(original)
  })
})
