import { describe, expect, it } from 'vitest'
import { ref } from 'vue'
import { useContributionPin } from './useContributionPin'
import { MOCK_ORIGIN } from '@/services/location'
import { offsetMeters } from '@/services/geo'
import type { LatLng } from '@/types'

function setup() {
  const position = ref<LatLng | null>({ ...MOCK_ORIGIN })
  const issue = ref<string | null>(null)
  const bypass = ref(false)
  return { position, issue, bypass, ...useContributionPin(position, issue, bypass) }
}

describe('Add CR pin confirmation and proximity', () => {
  it('defaults to GPS and follows a new GPS fix in GPS mode', () => {
    const state = setup()
    expect(state.pin.value).toEqual(MOCK_ORIGIN)
    expect(state.pinDistance.value).toBe(0)
    const moved = offsetMeters(MOCK_ORIGIN, 20, 0)
    state.position.value = moved
    expect(state.pin.value).toEqual(moved)
  })

  it('only changes the proposed restroom location after confirmation and keeps GPS separate', () => {
    const state = setup()
    state.open()
    const chosen = offsetMeters(MOCK_ORIGIN, 70, 0)
    state.pick(chosen)
    expect(state.editing.value).toBe(true)
    expect(state.pin.value).toEqual(MOCK_ORIGIN)
    expect(state.draft.value).toEqual(chosen)
    expect(state.confirm()).toBe(true)
    expect(state.pin.value).toEqual(chosen)
    expect(state.position.value).toEqual(MOCK_ORIGIN)
    expect(state.editing.value).toBe(false)
    expect(state.draft.value).toBeNull()
  })

  it('cancels without changing the prior confirmed pin and explicitly returns to GPS', () => {
    const state = setup()
    state.open()
    const chosen = offsetMeters(MOCK_ORIGIN, 40, 0)
    state.pick(chosen)
    state.confirm()
    state.open()
    state.pick(offsetMeters(MOCK_ORIGIN, 90, 0))
    state.cancel()
    expect(state.pin.value).toEqual(chosen)
    state.useGps()
    expect(state.pin.value).toEqual(MOCK_ORIGIN)
    expect(state.confirmed.value).toBeNull()
  })

  it('blocks a pin beyond 150 meters and keeps a manually confirmed pin fixed when GPS moves', () => {
    const state = setup()
    state.open()
    state.pick(offsetMeters(MOCK_ORIGIN, 200, 0))
    expect(state.draftIssue.value).toMatch(/150 m/)
    expect(state.confirm()).toBe(false)
    const chosen = offsetMeters(MOCK_ORIGIN, 80, 0)
    state.pick(chosen)
    expect(state.confirm()).toBe(true)
    state.position.value = offsetMeters(MOCK_ORIGIN, -200, 0)
    expect(state.pin.value).toEqual(chosen)
    expect(state.pinIssue.value).toMatch(/150 m/)
  })

  it('blocks stale, missing or inaccurate GPS even when the dev proximity bypass is on', () => {
    const state = setup()
    state.bypass.value = true
    state.open()
    state.pick(offsetMeters(MOCK_ORIGIN, 200, 0))
    expect(state.draftIssue.value).toBeNull()
    state.issue.value = 'Your location is out of date.'
    expect(state.confirm()).toBe(false)
    expect(state.pinIssue.value).toMatch(/out of date/)
    state.issue.value = 'Location accuracy is about 100 m.'
    expect(state.confirm()).toBe(false)
    state.position.value = null
    expect(state.canOpen.value).toBe(false)
    expect(state.confirm()).toBe(false)
  })

  it('ignores invalid and non-picker map taps and never mutates a chosen point', () => {
    const state = setup()
    const chosen = offsetMeters(MOCK_ORIGIN, 30, 0)
    state.pick(chosen)
    expect(state.draft.value).toBeNull()
    state.open()
    state.pick({ lat: 91, lng: 121 })
    expect(state.draft.value).toEqual(MOCK_ORIGIN)
    state.pick(chosen)
    const copy = { ...chosen }
    chosen.lat = NaN
    expect(state.confirm()).toBe(true)
    expect(state.pin.value).toEqual(copy)
  })
})
