import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, disposePinia, setActivePinia, type Pinia } from 'pinia'
import {
  CONTRIBUTION_MAX_ACCURACY_M, EMERGENCY_MAX_ACCURACY_M, getCurrentPosition,
  LOCATION_MAX_AGE_MS, LOCATION_TIMEOUT_MS, locationIssue, MOCK_ORIGIN, normalizeLocationError,
} from './location'
import { useLocationStore } from '@/stores/location'
import { useSettingsStore } from '@/stores/settings'
import { errorMessage } from './errors'

const { gps, native, platform, checkPermissions, requestPermissions } = vi.hoisted(() => ({
  gps: vi.fn(), native: vi.fn(), platform: vi.fn(), checkPermissions: vi.fn(), requestPermissions: vi.fn(),
}))
vi.mock('@capacitor/core', async importOriginal => ({
  ...await importOriginal<typeof import('@capacitor/core')>(),
  Capacitor: { isNativePlatform: native, getPlatform: platform },
}))
vi.mock('@capacitor/geolocation', () => ({ Geolocation: { getCurrentPosition: gps, checkPermissions, requestPermissions } }))

const realPosition = { lat: 14.61, lng: 121.01 }
function sample(accuracy = 12, timestamp = Date.now()) {
  return { coords: { latitude: realPosition.lat, longitude: realPosition.lng, accuracy }, timestamp }
}
function deferred() {
  let resolve!: (value: ReturnType<typeof sample>) => void
  let reject!: (reason: unknown) => void
  const promise = new Promise<ReturnType<typeof sample>>((yes, no) => { resolve = yes; reject = no })
  return { promise, resolve, reject }
}

let pinia: Pinia
beforeEach(() => {
  vi.useFakeTimers()
  vi.setSystemTime(new Date('2026-12-18T00:00:00Z'))
  localStorage.clear()
  gps.mockReset()
  native.mockReset().mockReturnValue(false)
  platform.mockReset().mockReturnValue('web')
  checkPermissions.mockReset()
  requestPermissions.mockReset()
  gps.mockImplementation(async () => sample())
  pinia = createPinia()
  setActivePinia(pinia)
})
afterEach(() => {
  disposePinia(pinia)
  vi.useRealTimers()
  localStorage.clear()
})

describe('GPS service', () => {
  it('retains accuracy and the actual device timestamp and requests a fresh sample', async () => {
    const timestamp = Date.now() - 2000
    gps.mockResolvedValueOnce(sample(19, timestamp))
    await expect(getCurrentPosition(false)).resolves.toEqual({
      position: realPosition, accuracyM: 19, timestamp, isMock: false,
    })
    expect(gps).toHaveBeenCalledWith({ enableHighAccuracy: true, timeout: 10_000, maximumAge: 0 })
    expect(checkPermissions).not.toHaveBeenCalled()
    expect(requestPermissions).not.toHaveBeenCalled()
  })

  it('labels development mock GPS and generates a fresh mock timestamp', async () => {
    const a = await getCurrentPosition(true)
    vi.setSystemTime(Date.now() + 1000)
    const b = await getCurrentPosition(true)
    expect(a).toMatchObject({ position: MOCK_ORIGIN, accuracyM: 0, isMock: true })
    expect(b.timestamp).toBe(a.timestamp + 1000)
    expect(gps).not.toHaveBeenCalled()
  })

  it.each([
    [{ code: 1 }, 'denied'],
    [{ code: 'OS-PLUG-GLOC-0003' }, 'denied'],
    [{ code: 'OS-PLUG-GLOC-0007' }, 'disabled'],
    [{ code: 'OS-PLUG-GLOC-0009' }, 'disabled'],
    [{ code: 'OS-PLUG-GLOC-0010', message: 'Could not obtain location in time' }, 'timeout'],
    [{ code: 'OS-PLUG-GLOC-0011', message: 'Invalid timeout' }, 'unavailable'],
    [{ code: 'OS-PLUG-GLOC-0014' }, 'unavailable'],
    [{ code: 'OS-PLUG-GLOC-0015' }, 'unavailable'],
    [{ code: 'OS-PLUG-GLOC-0016' }, 'unavailable'],
    [{ code: 'OS-PLUG-GLOC-0017' }, 'disabled'],
    [{ code: 'OS-PLUG-GLOC-0018' }, 'unavailable'],
    [{ message: 'Location permission was denied' }, 'denied'],
    [{ message: 'location disabled' }, 'disabled'],
    [{ message: 'Location services are not enabled' }, 'disabled'],
    [{ code: 3 }, 'timeout'],
    [{ code: 2 }, 'unavailable'],
    [{ message: 'Google Play Services not available' }, 'unavailable'],
    [{ message: 'Only secure origins are allowed' }, 'denied'],
  ])('distinguishes device/browser failure %j', (raw, code) => {
    const error = normalizeLocationError(raw)
    expect(error.code).toBe(code)
    expect(errorMessage(error)).toBe(error.message)
  })

  it('rejects invalid coordinates, accuracy and timestamps', async () => {
    for (const bad of [
      { ...sample(), coords: { latitude: 91, longitude: 0, accuracy: 10 } },
      { ...sample(), coords: { latitude: 0, longitude: Infinity, accuracy: 10 } },
      sample(NaN), sample(-1), sample(12, NaN),
    ]) {
      gps.mockResolvedValueOnce(bad)
      await expect(getCurrentPosition(false)).rejects.toMatchObject({ code: 'unavailable' })
    }
  })

  it('stops waiting when the native request never returns', async () => {
    gps.mockReturnValueOnce(new Promise(() => {}))
    const promise = getCurrentPosition(false)
    const assertion = expect(promise).rejects.toMatchObject({ code: 'timeout' })
    await vi.advanceTimersByTimeAsync(LOCATION_TIMEOUT_MS)
    await assertion
  })

  it('checks freshness and separate accuracy limits at their boundaries', () => {
    const fix = { position: realPosition, accuracyM: 50, timestamp: Date.now(), isMock: false }
    expect(locationIssue(fix, CONTRIBUTION_MAX_ACCURACY_M)).toBeNull()
    expect(locationIssue({ ...fix, accuracyM: 51 }, CONTRIBUTION_MAX_ACCURACY_M)?.code).toBe('inaccurate')
    expect(locationIssue({ ...fix, accuracyM: 150 }, EMERGENCY_MAX_ACCURACY_M)).toBeNull()
    expect(locationIssue({ ...fix, accuracyM: 151 }, EMERGENCY_MAX_ACCURACY_M)?.code).toBe('inaccurate')
    expect(locationIssue(fix, CONTRIBUTION_MAX_ACCURACY_M, fix.timestamp + LOCATION_MAX_AGE_MS - 1)).toBeNull()
    expect(locationIssue(fix, CONTRIBUTION_MAX_ACCURACY_M, fix.timestamp + LOCATION_MAX_AGE_MS)?.code).toBe('stale')
    expect(locationIssue(fix, CONTRIBUTION_MAX_ACCURACY_M, fix.timestamp - 1)?.code).toBe('stale')
    expect(locationIssue(null, CONTRIBUTION_MAX_ACCURACY_M)?.code).toBe('unavailable')
  })
})

describe('location store and contribution guards', () => {
  function realStore() {
    useSettingsStore().useMockLocation = false
    return useLocationStore()
  }

  it('deduplicates simultaneous startup/refresh and marks a fix expired without GPS polling', async () => {
    const loc = realStore()
    const a = loc.ensure()
    const b = loc.refresh()
    await Promise.all([a, b])
    expect(gps).toHaveBeenCalledOnce()
    expect(loc.position).toEqual(realPosition)
    expect(loc.contributionIssue).toBeNull()
    await vi.advanceTimersByTimeAsync(LOCATION_MAX_AGE_MS)
    expect(loc.contributionIssue).toMatch(/out of date/)
    expect(loc.emergencyIssue).toMatch(/out of date/)
    expect(() => loc.requireContributionPosition()).toThrow(/out of date/)
    expect(gps).toHaveBeenCalledOnce()
    await loc.refresh()
    expect(loc.contributionIssue).toBeNull()
    expect(gps).toHaveBeenCalledTimes(2)
  })

  it('blocks actions while a fix is being refreshed or missing', async () => {
    const loc = realStore()
    expect(() => loc.requireContributionPosition()).toThrow()
    const request = deferred()
    gps.mockReturnValueOnce(request.promise)
    const refresh = loc.refresh()
    expect(loc.loading).toBe(true)
    expect(() => loc.requireContributionPosition()).toThrow(/Refreshing/)
    request.resolve(sample())
    await refresh
    expect(loc.requireContributionPosition()).toEqual(realPosition)
    expect(loc.loading).toBe(false)
  })

  it('does not reuse the old fix after a failed refresh and recovers on retry', async () => {
    const loc = realStore()
    await loc.refresh()
    gps.mockRejectedValueOnce({ code: 1 })
    await loc.refresh()
    expect(loc.position).toBeNull()
    expect(loc.error).toMatch(/permission was denied/)
    expect(() => loc.requireContributionPosition()).toThrow(/permission was denied/)
    expect(() => loc.requireEmergencyPosition()).toThrow(/permission was denied/)
    await loc.refresh()
    expect(loc.error).toBeNull()
    expect(loc.requireContributionPosition()).toEqual(realPosition)
  })

  it('rejects a coarse fix for contributions even with the development proximity bypass on', async () => {
    const loc = realStore()
    expect(useSettingsStore().bypassProximity).toBe(true)
    gps.mockResolvedValueOnce(sample(90))
    await loc.refresh()
    expect(loc.contributionIssue).toMatch(/50 m or better/)
    expect(() => loc.requireContributionPosition()).toThrow(/50 m or better/)
    expect(loc.requireEmergencyPosition()).toEqual(realPosition)
    gps.mockResolvedValueOnce(sample(400))
    await loc.refresh()
    expect(() => loc.requireEmergencyPosition()).toThrow(/150 m or better/)
  })

  it('rechecks the actual clock even if the UI timer has not run', async () => {
    const loc = realStore()
    await loc.refresh()
    vi.setSystemTime(Date.now() + LOCATION_MAX_AGE_MS)
    expect(() => loc.requireContributionPosition()).toThrow(/out of date/)
    expect(() => loc.requireEmergencyPosition()).toThrow(/out of date/)
  })

  it('never lets a late real GPS response replace a newer mock location', async () => {
    const loc = realStore()
    const request = deferred()
    gps.mockReturnValueOnce(request.promise)
    const old = loc.refresh()
    useSettingsStore().useMockLocation = true
    await loc.refresh()
    expect(loc.position).toEqual(MOCK_ORIGIN)
    request.resolve(sample())
    await old
    expect(loc.position).toEqual(MOCK_ORIGIN)
    expect(loc.fix?.isMock).toBe(true)
  })

  it('clears mock position immediately when switching to real GPS and keeps the new failure', async () => {
    const loc = useLocationStore()
    await loc.refresh()
    expect(loc.fix?.isMock).toBe(true)
    gps.mockRejectedValueOnce({ code: 1 })
    useSettingsStore().useMockLocation = false
    expect(loc.position).toBeNull()
    await loc.refresh()
    expect(loc.error).toMatch(/permission was denied/)
    expect(loc.position).toBeNull()
  })

  it('ignores late success after timeout in the service', async () => {
    const loc = realStore()
    const request = deferred()
    gps.mockReturnValueOnce(request.promise)
    const timed = loc.refresh()
    await vi.advanceTimersByTimeAsync(LOCATION_TIMEOUT_MS)
    await timed
    expect(loc.error).toMatch(/took too long/)
    await loc.refresh()
    const current = loc.fix
    request.resolve(sample(9))
    await Promise.resolve()
    expect(loc.fix).toBe(current)
  })
})


describe('Android permission flow', () => {
  beforeEach(() => {
    native.mockReturnValue(true)
    platform.mockReturnValue('android')
    checkPermissions.mockResolvedValue({ location: 'granted', coarseLocation: 'granted' })
  })

  it('uses existing precise permission without requesting another dialog', async () => {
    await expect(getCurrentPosition(false, false)).resolves.toMatchObject({ isMock: false, accuracyM: 12 })
    expect(gps).toHaveBeenCalledWith({ enableHighAccuracy: true, timeout: 10_000, maximumAge: 0 })
    expect(requestPermissions).not.toHaveBeenCalled()
  })

  it('does not re-request precise permission when approximate access is already granted', async () => {
    checkPermissions.mockResolvedValue({ location: 'prompt-with-rationale', coarseLocation: 'granted' })
    const fix = await getCurrentPosition(false)
    expect(fix).toMatchObject({ isApproximate: true, accuracyM: 12 })
    expect(requestPermissions).not.toHaveBeenCalled()
    expect(gps).toHaveBeenCalledWith({ enableHighAccuracy: false, timeout: 10_000, maximumAge: 0 })
    expect(locationIssue(fix, CONTRIBUTION_MAX_ACCURACY_M)?.code).toBe('inaccurate')
    expect(locationIssue(fix, EMERGENCY_MAX_ACCURACY_M)?.code).toBe('inaccurate')
  })

  it('offers explicit permission on automatic startup without opening the system dialog', async () => {
    checkPermissions.mockResolvedValue({ location: 'prompt', coarseLocation: 'prompt' })
    useSettingsStore().useMockLocation = false
    const loc = useLocationStore()
    await loc.ensure()
    expect(loc.permissionNeeded).toBe(true)
    expect(requestPermissions).not.toHaveBeenCalled()
    expect(gps).not.toHaveBeenCalled()
    requestPermissions.mockResolvedValue({ location: 'granted', coarseLocation: 'granted' })
    await loc.refresh()
    expect(requestPermissions).toHaveBeenCalledWith({ permissions: ['location'] })
    expect(loc.permissionNeeded).toBe(false)
    expect(loc.position).toEqual(realPosition)
  })

  it('allows time to answer the OS prompt before starting the GPS timeout', async () => {
    checkPermissions.mockResolvedValue({ location: 'prompt', coarseLocation: 'prompt' })
    let grant!: (value: { location: string; coarseLocation: string }) => void
    requestPermissions.mockImplementation(() => new Promise(resolve => { grant = resolve }))
    const result = getCurrentPosition(false)
    await vi.advanceTimersByTimeAsync(LOCATION_TIMEOUT_MS * 2)
    expect(gps).not.toHaveBeenCalled()
    grant({ location: 'prompt-with-rationale', coarseLocation: 'granted' })
    await expect(result).resolves.toMatchObject({ isApproximate: true })
    expect(gps).toHaveBeenCalledOnce()
  })

  it('requires a fresh fix after denial and avoids requesting permanent denial again', async () => {
    checkPermissions.mockResolvedValue({ location: 'denied', coarseLocation: 'denied' })
    await expect(getCurrentPosition(false)).rejects.toMatchObject({ code: 'denied' })
    expect(requestPermissions).not.toHaveBeenCalled()
    expect(gps).not.toHaveBeenCalled()
  })

  it('handles denial of the permission prompt without retrieving GPS', async () => {
    checkPermissions.mockResolvedValue({ location: 'prompt', coarseLocation: 'prompt' })
    requestPermissions.mockResolvedValue({ location: 'prompt-with-rationale', coarseLocation: 'prompt-with-rationale' })
    await expect(getCurrentPosition(false)).rejects.toMatchObject({ code: 'denied' })
    expect(gps).not.toHaveBeenCalled()
  })

  it('handles disabled device location during permission check', async () => {
    checkPermissions.mockRejectedValue({ code: 'OS-PLUG-GLOC-0007' })
    await expect(getCurrentPosition(false)).rejects.toMatchObject({ code: 'disabled' })
    expect(requestPermissions).not.toHaveBeenCalled()
    expect(gps).not.toHaveBeenCalled()
  })

  it('does not open a permission prompt after the requesting account or store is cleared', async () => {
    let resolve!: (value: { location: string; coarseLocation: string }) => void
    checkPermissions.mockImplementation(() => new Promise(yes => { resolve = yes }))
    useSettingsStore().useMockLocation = false
    const loc = useLocationStore()
    const pending = loc.refresh()
    loc.clear()
    resolve({ location: 'prompt', coarseLocation: 'prompt' })
    await pending
    expect(requestPermissions).not.toHaveBeenCalled()
    expect(gps).not.toHaveBeenCalled()
    expect(loc.position).toBeNull()
  })

  it('retains approximate coordinates for Explore but rejects protected location actions', async () => {
    checkPermissions.mockResolvedValue({ location: 'denied', coarseLocation: 'granted' })
    useSettingsStore().useMockLocation = false
    const loc = useLocationStore()
    await loc.refresh()
    expect(loc.position).toEqual(realPosition)
    expect(loc.emergencyIssue).toContain('Approximate location')
    expect(() => loc.requireEmergencyPosition()).toThrow(/Approximate/)
    expect(() => loc.requireContributionPosition()).toThrow(/Approximate/)
    checkPermissions.mockResolvedValue({ location: 'granted', coarseLocation: 'granted' })
    await loc.refresh(false)
    expect(loc.requireEmergencyPosition()).toEqual(realPosition)
    expect(loc.requireContributionPosition()).toEqual(realPosition)
  })
})
