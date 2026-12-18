import { beforeEach, describe, expect, it, vi } from 'vitest'
import { openNativeWalkingDirections, usesNativeNavigation, walkingDirectionsUrl } from './navigation'

const { native, openUrl } = vi.hoisted(() => ({ native: vi.fn(), openUrl: vi.fn() }))
vi.mock('@capacitor/core', () => ({ Capacitor: { isNativePlatform: native } }))
vi.mock('@capacitor/app-launcher', () => ({ AppLauncher: { openUrl } }))

const destination = { lat: 14.554701, lng: 121.024403 }

beforeEach(() => {
  native.mockReset().mockReturnValue(false)
  openUrl.mockReset().mockResolvedValue({ completed: true })
})

describe('Google Maps walking links', () => {
  it('uses a fixed HTTPS endpoint, exact coordinates, walking mode and no origin or API key', () => {
    const link = walkingDirectionsUrl(destination)!
    const url = new URL(link)
    expect(url.origin + url.pathname).toBe('https://www.google.com/maps/dir/')
    expect(url.searchParams.get('api')).toBe('1')
    expect(url.searchParams.get('destination')).toBe('14.554701,121.024403')
    expect(url.searchParams.get('travelmode')).toBe('walking')
    expect([...url.searchParams.keys()]).toEqual(['api', 'destination', 'travelmode'])
    expect(link).toContain('%2C')
  })

  it('accepts zero and negative coordinates including valid geographic limits', () => {
    expect(new URL(walkingDirectionsUrl({ lat: 0, lng: 0 })!).searchParams.get('destination')).toBe('0,0')
    expect(new URL(walkingDirectionsUrl({ lat: -90, lng: -180 })!).searchParams.get('destination')).toBe('-90,-180')
  })

  it.each([undefined, null, { lat: NaN, lng: 121 }, { lat: 14, lng: Infinity },
    { lat: 91, lng: 121 }, { lat: 14, lng: -181 }])('rejects invalid destination %j', point => {
    expect(walkingDirectionsUrl(point)).toBeNull()
  })
})

describe('native link handoff', () => {
  it('does not call native plugin on web or PWA', async () => {
    expect(usesNativeNavigation()).toBe(false)
    expect(await openNativeWalkingDirections(destination)).toBe(false)
    expect(openUrl).not.toHaveBeenCalled()
  })

  it('hands the full HTTPS link to the installed app launcher without querying package names', async () => {
    native.mockReturnValue(true)
    expect(usesNativeNavigation()).toBe(true)
    expect(await openNativeWalkingDirections(destination)).toBe(true)
    expect(openUrl).toHaveBeenCalledOnce()
    expect(openUrl).toHaveBeenCalledWith({ url: walkingDirectionsUrl(destination) })
  })

  it('returns false if the platform has no link handler or the plugin fails', async () => {
    native.mockReturnValue(true)
    openUrl.mockResolvedValueOnce({ completed: false })
    expect(await openNativeWalkingDirections(destination)).toBe(false)
    openUrl.mockRejectedValueOnce(new Error('Plugin unavailable'))
    expect(await openNativeWalkingDirections(destination)).toBe(false)
  })

  it('never opens invalid native destinations', async () => {
    native.mockReturnValue(true)
    expect(await openNativeWalkingDirections({ lat: 91, lng: 0 })).toBe(false)
    expect(openUrl).not.toHaveBeenCalled()
  })
})
