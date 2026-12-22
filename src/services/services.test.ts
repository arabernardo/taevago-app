import { describe, expect, it } from 'vitest'
import { emergencyCost, matchesEmergencyOrigin, rankForEmergency } from './emergency'
import { formatDistance, haversineM, offsetMeters } from './geo'
import { bayesianScore, featureVerdict, trustLevelFor } from './scoring'
import { nameSimilarity } from './text'
import { availabilityAt, availabilityLabel, confirmationLabel, formatHours, isScheduledOpen, scheduleAvailability, timeAgo } from './time'
import { toPlaceView } from './placeView'
import type { OpeningHours, Place, PlaceView } from '@/types'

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
  })
  it('does not invent distance at zero, below ten meters, or for invalid values', () => {
    expect(formatDistance(0)).toBe('0 m')
    expect(formatDistance(4)).toBe('Under 10 m')
    expect(formatDistance(NaN)).toBe('Distance unavailable')
    expect(formatDistance(-5)).toBe('Distance unavailable')
    expect(haversineM({ lat: 100, lng: 121 }, { lat: 14, lng: 121 })).toBeNaN()
  })
  it('keeps antipodal distance finite and handles the dateline', () => {
    expect(haversineM({ lat: 89.99, lng: 0 }, { lat: -89.99, lng: 180 })).toBeCloseTo(Math.PI * 6371008.8, 0)
    expect(haversineM({ lat: 0, lng: 179.999 }, { lat: 0, lng: -179.999 })).toBeCloseTo(222.39, 0)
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

// Explicit +08:00 timestamps keep tests independent of the machine timezone.
const at = (local: string) => new Date(`2026-12-18T${local}:00+08:00`) // Friday
const daily = { opensAt: '08:00', closesAt: '17:00' }
const weekly: OpeningHours = { kind: 'weekly', days: {
  thu: { opensAt: '22:00', closesAt: '06:00' },
  fri: 'closed',
  sat: { opensAt: '09:00', closesAt: '12:00' },
} }

describe('Philippine opening hours', () => {
  it('uses Philippine local time, inclusive opening and exclusive closing', () => {
    expect(scheduleAvailability(daily, new Date('2026-12-18T00:00:00Z')).state).toBe('scheduled_open')
    expect(scheduleAvailability(daily, at('07:59')).state).toBe('scheduled_closed')
    expect(scheduleAvailability(daily, at('17:00')).state).toBe('scheduled_closed')
    expect(isScheduledOpen(scheduleAvailability(daily, at('09:00')))).toBe(true)
  })
  it('identifies closing soon without pretending to know walking time', () => {
    expect(scheduleAvailability(daily, at('16:29')).state).toBe('scheduled_open')
    const soon = scheduleAvailability(daily, at('16:30'))
    expect(soon).toEqual({ state: 'closing_soon', minutesUntilClose: 30 })
    expect(availabilityLabel(soon)).toContain('30 min (scheduled)')
    expect(isScheduledOpen(soon)).toBe(true)
    expect(scheduleAvailability(daily, at('16:59'))).toEqual({ state: 'closing_soon', minutesUntilClose: 1 })
  })
  it('handles daily overnight hours and 24:00 closing', () => {
    const overnight = { opensAt: '22:00', closesAt: '06:00' }
    expect(scheduleAvailability(overnight, at('23:30')).state).toBe('scheduled_open')
    expect(scheduleAvailability(overnight, at('02:00')).state).toBe('scheduled_open')
    expect(scheduleAvailability(overnight, at('06:00')).state).toBe('scheduled_closed')
    expect(scheduleAvailability({ opensAt: '18:00', closesAt: '24:00' }, at('23:59'))).toEqual({ state: 'closing_soon', minutesUntilClose: 1 })
  })
  it('distinguishes explicit 24-hour schedules from missing, malformed or ambiguous hours', () => {
    expect(scheduleAvailability({ kind: 'always' }, at('01:00')).state).toBe('scheduled_open')
    for (const hours of [null, { opensAt: '08:00', closesAt: '08:00' }, { opensAt: '25:00', closesAt: '17:00' },
      { opensAt: '8:00', closesAt: '17:00' }, { opensAt: '08:00', closesAt: '17:60' }]) {
      expect(scheduleAvailability(hours, at('09:00')).state).toBe('unknown')
      expect(formatHours(hours, at('09:00'))).toBe('Hours unknown')
    }
    expect(formatHours({ kind: 'always' })).toBe('Reported 24 hours')
    expect(scheduleAvailability(daily, new Date(NaN)).state).toBe('unknown')
  })
  it('honors weekday schedules, carryover from the prior night, closed days and missing days', () => {
    expect(scheduleAvailability(weekly, at('05:45'))).toEqual({ state: 'closing_soon', minutesUntilClose: 15 })
    expect(formatHours(weekly, at('05:45'))).toContain('Overnight until 06:00')
    expect(scheduleAvailability(weekly, at('06:00')).state).toBe('scheduled_closed')
    expect(scheduleAvailability(weekly, new Date('2026-12-19T10:00:00+08:00')).state).toBe('scheduled_open')
    expect(scheduleAvailability(weekly, new Date('2026-12-20T10:00:00+08:00')).state).toBe('unknown')
    expect(formatHours(weekly, at('12:00'))).toBe('Today: Closed (PH time)')
  })
  it('handles overnight across the Saturday/Sunday week boundary', () => {
    const hours: OpeningHours = { kind: 'weekly', days: { sat: { opensAt: '23:00', closesAt: '03:00' } } }
    expect(scheduleAvailability(hours, new Date('2026-12-20T02:00:00+08:00')).state).toBe('scheduled_open')
    expect(scheduleAvailability(hours, new Date('2026-12-20T03:00:00+08:00')).state).toBe('unknown')
  })
  it('gives reported closure and hidden status precedence over scheduled opening', () => {
    expect(availabilityAt({ hours: daily, status: 'closed' }, at('09:00')).state).toBe('reported_closed')
    expect(availabilityAt({ hours: daily, status: 'hidden' }, at('09:00')).state).toBe('unavailable')
    expect(availabilityAt({ hours: null, status: 'pending' }, at('09:00')).state).toBe('unknown')
  })
  it('never treats missing, invalid, future or legacy creation timestamps as confirmation', () => {
    const base = { createdAt: '2026-12-17T00:00:00Z', confirmedBy: [], ratingCount: 0 }
    for (const lastConfirmedAt of [null, 'invalid', '2027-01-01T00:00:00Z', base.createdAt]) {
      expect(confirmationLabel({ ...base, lastConfirmedAt }, at('09:00'))).toBe('Confirmation date unknown')
    }
    expect(confirmationLabel({ ...base, confirmedBy: ['another-user'], lastConfirmedAt: base.createdAt }, at('09:00'))).toContain('Last confirmed')
    expect(timeAgo('invalid', at('09:00'))).toBe('unknown')
  })
})

describe('text', () => {
  it('similar names score higher', () => {
    expect(nameSimilarity('Plaza Mayor Mall CR', 'Plaza Mayor Mall - Food Court CR')).toBeGreaterThan(0.5)
    expect(nameSimilarity('Plaza Mayor Mall', 'Gas Station')).toBe(0)
  })
})

const origin = { lat: 14.55, lng: 121.02 }
function mk(id: string, distanceM: number, access: PlaceView['access'] = 'free', extra: Partial<Place> = {}): PlaceView {
  const place: Place = { id, name: id, type: 'public', access, status: 'live', source: 'user',
    location: offsetMeters(origin, distanceM, 0), hours: daily, features: {},
    ratingAvg: 3.5, ratingCount: 0, createdBy: 'other', confirmedBy: ['someone'],
    createdAt: '2026-11-01T00:00:00Z', lastConfirmedAt: '2026-12-17T00:00:00Z', ...extra }
  return { ...toPlaceView(place, origin, at('09:00')), distanceM }
}

describe('emergency ranking', () => {
  const rank = (places: PlaceView[]) => rankForEmergency(places, 5, at('09:00'))
  it('prefers an easy-access place over a slightly closer restricted one', () => {
    expect(rank([mk('near-restricted', 100, 'customers_only'), mk('free', 200)])[0].id).toBe('free')
  })
  it('prioritizes scheduled open, closing soon and unknown in that order, not just distance', () => {
    expect(rank([mk('unknown', 10, 'free', { hours: null }),
      mk('soon', 20, 'free', { hours: { opensAt: '08:00', closesAt: '09:20' } }),
      mk('open', 300)]).map(p => p.id)).toEqual(['open', 'soon', 'unknown'])
  })
  it('drops scheduled closed, reported closed, hidden and invalid coordinates or distances', () => {
    expect(rank([mk('closed-hours', 10, 'free', { hours: { opensAt: '10:00', closesAt: '11:00' } }),
      mk('reported-closed', 10, 'free', { status: 'closed' }), mk('hidden', 10, 'free', { status: 'hidden' }),
      mk('outside', 3001), mk('negative', -1), mk('nan', NaN), mk('invalid-pin', 10, 'free', { location: { lat: 91, lng: 121 } })])).toHaveLength(0)
  })
  it('penalizes pending, poorly rated and stale or unknown confirmations', () => {
    const base = mk('base', 100)
    for (const p of [mk('pending', 100, 'free', { status: 'pending' }),
      mk('old', 100, 'free', { lastConfirmedAt: '2026-10-01T00:00:00Z' }),
      mk('unknown', 100, 'free', { lastConfirmedAt: null }),
      mk('low', 100, 'free', { ratingCount: 30, ratingAvg: 1 })]) {
      expect(emergencyCost(p, at('09:00'))).toBeGreaterThan(emergencyCost(base, at('09:00')))
    }
    expect(rank([mk('stale', 100, 'free', { lastConfirmedAt: null }), mk('recent', 200)])[0].id).toBe('recent')
  })
  it('returns unknown fallbacks when no scheduled-open or closing-soon option remains', () => {
    const known = mk('open', 100)
    const unknown = mk('unknown', 50, 'free', { hours: null })
    expect(rankForEmergency([known, unknown], 5, at('17:00')).map(p => p.id)).toEqual(['unknown'])
    expect(rankForEmergency([known, unknown], 5, at('09:00')).map(p => p.id)).toEqual(['open', 'unknown'])
  })
  it('uses current schedule instead of a stale cached availability snapshot', () => {
    const old = mk('old', 10)
    expect(old.availability.state).toBe('scheduled_open')
    expect(rankForEmergency([old], 5, at('17:00'))).toEqual([])
  })
  it('limits unique candidates deterministically without mutating the original list', () => {
    const places = ['z', 'a', 'c', 'b', 'y', 'x'].map(id => mk(id, 100))
    const original = places.map(p => p.id)
    expect(rank([...places, places[0]]).map(p => p.id)).toEqual(['a', 'b', 'c', 'x', 'y'])
    expect(places.map(p => p.id)).toEqual(original)
  })
  it('matches emergency results only to their exact query origin', () => {
    const result = { origin, places: [mk('a', 100)] }
    expect(matchesEmergencyOrigin(result, { ...origin })).toBe(true)
    expect(matchesEmergencyOrigin(result, { ...origin, lat: origin.lat + 0.001 })).toBe(false)
    expect(matchesEmergencyOrigin(result, null)).toBe(false)
    expect(matchesEmergencyOrigin(undefined, origin)).toBe(false)
  })
})
