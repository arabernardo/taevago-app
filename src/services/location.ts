import { Geolocation } from '@capacitor/geolocation'
import { appEnvironment } from '@/config/environment'
import type { LatLng, LocationFix } from '@/types'

/** Pretend position used only when the development mock-location switch is on. */
export const MOCK_ORIGIN: LatLng = { lat: 14.5547, lng: 121.0244 }
export const LOCATION_MAX_AGE_MS = 60_000
export const CONTRIBUTION_MAX_ACCURACY_M = 50
export const EMERGENCY_MAX_ACCURACY_M = 150
export const LOCATION_TIMEOUT_MS = 15_000

type LocationErrorCode = 'denied' | 'disabled' | 'timeout' | 'unavailable' | 'stale' | 'inaccurate' | 'loading'

export class LocationError extends Error {
  constructor(public readonly code: LocationErrorCode, message: string) {
    super(message)
    this.name = 'LocationError'
  }
}

export function normalizeLocationError(error: unknown): LocationError {
  if (error instanceof LocationError) return error
  const raw = error as { code?: unknown; message?: unknown } | null
  const message = typeof raw?.message === 'string' ? raw.message : typeof error === 'string' ? error : ''
  // Browser numeric codes and the messages emitted by the installed Capacitor 6 plugin.
  if (/secure origin|secure context|insecure origin/i.test(message)) {
    return new LocationError('denied', 'Location access needs HTTPS or localhost. Open the secure site, then try again.')
  }
  if (raw?.code === 1 || /permission.*(denied|not granted)|denied.*permission|not authorized/i.test(message)) {
    return new LocationError('denied', 'Location permission was denied. Allow location access in your browser or app settings, then try again.')
  }
  if (/location.*(disabled|not enabled)|location services.*off/i.test(message)) {
    return new LocationError('disabled', 'Location services are turned off. Turn on device location and try again.')
  }
  if (raw?.code === 3 || /timeout|timed out/i.test(message)) {
    return new LocationError('timeout', 'Getting your location took too long. Try again in a place with a better signal.')
  }
  return new LocationError('unavailable', 'Your location is unavailable. Check device location, internet or GPS signal, then try again.')
}

export function locationIssue(fix: LocationFix | null, maxAccuracyM: number, now = Date.now()): LocationError | null {
  if (!fix) return new LocationError('unavailable', 'Get your current location first.')
  if (now < fix.timestamp || now - fix.timestamp >= LOCATION_MAX_AGE_MS) {
    return new LocationError('stale', 'Your location is out of date. Refresh it to continue.')
  }
  if (fix.accuracyM > maxAccuracyM) {
    return new LocationError('inaccurate', `Location accuracy is about ${Math.ceil(fix.accuracyM)} m. Need ${maxAccuracyM} m or better. Try again with precise location enabled.`)
  }
  return null
}

export async function getCurrentPosition(useMock: boolean): Promise<LocationFix> {
  if (appEnvironment.allowDevTools && useMock === true) {
    return { position: { ...MOCK_ORIGIN }, accuracyM: 0, timestamp: Date.now(), isMock: true }
  }

  // No background tracking or cached fixes. Capacitor 6 Android ignores the
  // native getCurrentPosition timeout, so also bound the wait in this layer.
  let timer: ReturnType<typeof setTimeout> | undefined
  try {
    const pos = await Promise.race([
      Geolocation.getCurrentPosition({ enableHighAccuracy: true, timeout: 10_000, maximumAge: 0 }),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(normalizeLocationError({ code: 3 })), LOCATION_TIMEOUT_MS)
      }),
    ])
    const { latitude: lat, longitude: lng, accuracy } = pos.coords
    if (!Number.isFinite(lat) || Math.abs(lat) > 90 || !Number.isFinite(lng) || Math.abs(lng) > 180 ||
        !Number.isFinite(accuracy) || accuracy < 0 || !Number.isFinite(pos.timestamp) || pos.timestamp <= 0) {
      throw new LocationError('unavailable', 'The device returned invalid location data. Try again.')
    }
    return { position: { lat, lng }, accuracyM: accuracy, timestamp: pos.timestamp, isMock: false }
  } catch (error) {
    throw normalizeLocationError(error)
  } finally {
    clearTimeout(timer)
  }
}
