import { describe, expect, it } from 'vitest'
import { preparePlaceSubmission, type DuplicateResult } from './contributionPin'
import { MOCK_ORIGIN } from '@/services/location'
import { offsetMeters } from '@/services/geo'
import type { NewPlaceInput, PlaceView } from '@/types'

const gps = { ...MOCK_ORIGIN }
const target = offsetMeters(gps, 80, 0)
const form: Omit<NewPlaceInput, 'location' | 'notDuplicate'> = {
  name: 'New CR', type: 'public', access: 'free', features: [],
}
const check: DuplicateResult = { pin: target, name: form.name, places: [] }

describe('Add CR write boundary', () => {
  it('snapshots the selected pin and actual GPS as distinct coordinates', () => {
    const result = preparePlaceSubmission(form, gps, target, check, true, true, false)
    expect(result.input.location).toEqual(target)
    expect(result.userLocation).toEqual(gps)
    expect(result.input.location).not.toEqual(result.userLocation)
    expect(result.input.location).not.toBe(target)
    expect(result.userLocation).not.toBe(gps)
    expect(result.input.notDuplicate).toBe(false)
  })

  it('rejects a missing, stale or pending duplicate check even if an old override is true', () => {
    expect(() => preparePlaceSubmission(form, gps, target, undefined, true, true, false)).toThrow('DUPLICATE_CHECK')
    expect(() => preparePlaceSubmission(form, gps, target, check, false, true, false)).toThrow('DUPLICATE_CHECK')
    expect(() => preparePlaceSubmission({ ...form, name: 'Another CR' }, gps, target, check, true, true, false)).toThrow('DUPLICATE_CHECK')
    expect(() => preparePlaceSubmission(form, gps, offsetMeters(gps, 50, 0), check, true, true, false)).toThrow('DUPLICATE_CHECK')
  })

  it('only sends a duplicate override after reviewing suggestions for this name and pin', () => {
    const withDupe = { ...check, places: [{ id: 'existing' } as PlaceView] }
    expect(() => preparePlaceSubmission(form, gps, target, withDupe, true, false, false)).toThrow('DUPLICATE_CHECK')
    expect(preparePlaceSubmission(form, gps, target, withDupe, true, true, false).input.notDuplicate).toBe(true)
  })

  it('blocks a confirmed pin that is too far from the latest actual GPS position', () => {
    const moved = offsetMeters(gps, -200, 0)
    expect(() => preparePlaceSubmission(form, moved, target, check, true, true, false)).toThrow('TOO_FAR')
  })
})
