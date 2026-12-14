import { describe, expect, it } from 'vitest'
import { rankForEmergency } from './emergency'
import { formatDistance, haversineM, offsetMeters, walkingMinutes } from './geo'
import { bayesianScore, featureVerdict, trustLevelFor } from './scoring'
import { nameSimilarity } from './text'
import { isOpenNow } from './time'
import type { PlaceView } from '@/types'

describe('geo', () => {
  it('measures distance', () => {
    expect(haversineM({ lat: 14.5, lng: 121 }, { lat: 14.501, lng: 121 })).toBeGreaterThan(110)
    expect(haversineM({ lat: 14.5, lng: 121 }, { lat: 14.501, lng: 121 })).toBeLessThan(113)
  })
  it('round-trips offsets', () => {
    const o = { lat: 14.55, lng: 121.02 }
    expect(haversineM(o, offsetMeters(o, 300, 400))).toBeGreaterThan(495)
    expect(haversineM(o, offsetMeters(o, 300, 400))).toBeLessThan(505)
  })
  it('formats', () => {
    expect(formatDistance(120)).toBe('120 m')
    expect(formatDistance(1250)).toBe('1.3 km')
    expect(walkingMinutes(160)).toBe(2)
  })
})

describe('scoring', () => {
  it('one 5-star review does not beat 80 reviews at 4.6', () => {
    expect(bayesianScore(5, 1)).toBeLessThan(bayesianScore(4.6, 80))
  })
  it('feature verdicts', () => {
    expect(featureVerdict({ yes: 9, total: 10 })).toBe('yes')
    expect(featureVerdict({ yes: 1, total: 10 })).toBe('no')
    expect(featureVerdict({ yes: 1, total: 1 })).toBe('unknown')
  })
  it('trust levels', () => {
    expect(trustLevelFor(0)).toBe('newcomer')
    expect(trustLevelFor(5)).toBe('regular')
    expect(trustLevelFor(25)).toBe('tae_hero')
  })
})

describe('time', () => {
  it('handles normal and overnight ranges', () => {
    expect(isOpenNow({ opensAt: '08:00', closesAt: '17:00' }, new Date(2025, 0, 1, 9, 0))).toBe(true)
    expect(isOpenNow({ opensAt: '08:00', closesAt: '17:00' }, new Date(2025, 0, 1, 18, 0))).toBe(false)
    expect(isOpenNow({ opensAt: '22:00', closesAt: '06:00' }, new Date(2025, 0, 1, 2, 0))).toBe(true)
    expect(isOpenNow(null, new Date())).toBe(true)
  })
})

describe('text', () => {
  it('similar names score higher', () => {
    expect(nameSimilarity('Plaza Mayor Mall CR', 'Plaza Mayor Mall - Food Court CR')).toBeGreaterThan(0.5)
    expect(nameSimilarity('Plaza Mayor Mall', 'Gas Station')).toBe(0)
  })
})

describe('emergency ranking', () => {
  const base = { ratingCount: 0, score: 3.5, status: 'live', isOpen: true } as const
  const mk = (id: string, distanceM: number, access: PlaceView['access']): PlaceView =>
    ({ ...base, id, distanceM, access }) as unknown as PlaceView
  it('prefers an easy-access place over a slightly closer restricted one', () => {
    const ranked = rankForEmergency([mk('near-restricted', 100, 'customers_only'), mk('free', 200, 'free')])
    expect(ranked[0].id).toBe('free')
  })
  it('drops closed places', () => {
    const closed = { ...mk('c', 10, 'free'), isOpen: false } as PlaceView
    expect(rankForEmergency([closed])).toHaveLength(0)
  })
})
