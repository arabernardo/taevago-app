import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { effectScope, type EffectScope } from 'vue'
import { usePersistedRef } from './usePersistedRef'

const { native, get, set } = vi.hoisted(() => ({
  native: vi.fn(() => false), get: vi.fn(), set: vi.fn(),
}))
vi.mock('@capacitor/core', () => ({ Capacitor: { isNativePlatform: native } }))
vi.mock('@capacitor/preferences', () => ({ Preferences: { get, set } }))
const valid = (value: unknown): value is 'map' | 'list' => value === 'map' || value === 'list'
let scope: EffectScope
beforeEach(() => {
  vi.clearAllMocks()
  localStorage.clear()
  native.mockReturnValue(false)
  get.mockResolvedValue({ value: null })
  set.mockResolvedValue(undefined)
  scope = effectScope()
})
afterEach(() => { scope.stop(); localStorage.clear() })
const make = (restore?: (value: 'map' | 'list') => 'map' | 'list') =>
  scope.run(() => usePersistedRef<'map' | 'list'>('view', 'map', valid, restore))!

describe('device preferences', () => {
  it('validates and saves web values without calling the native plugin', () => {
    localStorage.setItem('view', '"invalid"')
    const view = make()
    expect(view.value).toBe('map')
    view.value = 'list'
    expect(localStorage.getItem('view')).toBe('"list"')
    expect(get).not.toHaveBeenCalled()
    expect(set).not.toHaveBeenCalled()
  })
  it('restores native preference and does not overwrite it while hydrating', async () => {
    native.mockReturnValue(true)
    get.mockResolvedValue({ value: '"list"' })
    const view = make()
    await vi.waitFor(() => expect(view.value).toBe('list'))
    expect(set).not.toHaveBeenCalled()
    view.value = 'map'
    await vi.waitFor(() => expect(set).toHaveBeenCalledWith({ key: 'view', value: '"map"' }))
  })
  it('migrates a valid local preference only if native storage is empty', async () => {
    native.mockReturnValue(true)
    localStorage.setItem('view', '"list"')
    const view = make()
    expect(view.value).toBe('list')
    await vi.waitFor(() => expect(set).toHaveBeenCalledWith({ key: 'view', value: '"list"' }))
    expect(localStorage.getItem('view')).toBe('"list"')
  })
  it('never overwrites a new choice with delayed hydration', async () => {
    native.mockReturnValue(true)
    let resolve!: (value: { value: string }) => void
    get.mockImplementationOnce(() => new Promise(yes => { resolve = yes }))
    const view = make()
    await vi.waitFor(() => expect(get).toHaveBeenCalled())
    view.value = 'list'
    resolve({ value: '"map"' })
    await vi.waitFor(() => expect(set).toHaveBeenCalledWith({ key: 'view', value: '"list"' }))
    expect(view.value).toBe('list')
  })
  it('uses a list on offline restoration without replacing the saved map preference', async () => {
    native.mockReturnValue(true)
    get.mockResolvedValue({ value: '"map"' })
    const view = make(() => 'list')
    await vi.waitFor(() => expect(view.value).toBe('list'))
    expect(set).not.toHaveBeenCalled()
  })
  it('falls back to local storage if native writing fails', async () => {
    native.mockReturnValue(true)
    set.mockRejectedValueOnce(new Error('unavailable'))
    const view = make()
    view.value = 'list'
    await vi.waitFor(() => expect(localStorage.getItem('view')).toBe('"list"'))
  })
})
