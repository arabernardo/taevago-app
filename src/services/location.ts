import { Capacitor } from '@capacitor/core'
import { Geolocation } from '@capacitor/geolocation'
import { appEnvironment } from '@/config/environment'
import type { LatLng, LocationFix } from '@/types'

/** Pretend position used only when the development mock-location switch is on. */
export const MOCK_ORIGIN: LatLng = { lat: 14.5547, lng: 121.0244 }
export const LOCATION_MAX_AGE_MS = 60_000
export const CONTRIBUTION_MAX_ACCURACY_M = 50
export const EMERGENCY_MAX_ACCURACY_M = 150
export const LOCATION_TIMEOUT_MS = 15_000

type LocationErrorCode = 'permission-required' | 'denied' | 'disabled' | 'timeout' | 'unavailable' | 'stale' | 'inaccurate' | 'loading'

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
  // Capacitor 8 native codes are strings, distinct from browser numeric codes.
  switch (raw?.code) {
    case 'OS-PLUG-GLOC-0003':
    case 'OS-PLUG-GLOC-0008':
      return new LocationError('denied', 'Location permission was denied or restricted. Allow location access in your app settings, then try again.')
    case 'OS-PLUG-GLOC-0007':
    case 'OS-PLUG-GLOC-0009':
      return new LocationError('disabled', 'Location services are turned off. Turn on device location and try again.')
    case 'OS-PLUG-GLOC-0010':
      return new LocationError('timeout', 'Getting your location took too long. Try again in a place with a better signal.')
    case 'OS-PLUG-GLOC-0014':
    case 'OS-PLUG-GLOC-0015':
      return new LocationError('unavailable', 'Google Play services could not provide location. Check your device or emulator and try again.')
    case 'OS-PLUG-GLOC-0016':
      return new LocationError('unavailable', 'Check your device location settings, then try again.')
    case 'OS-PLUG-GLOC-0017':
      return new LocationError('disabled', 'Device location and network are turned off. Enable location and try again.')
    case 'OS-PLUG-GLOC-0018':
      return new LocationError('unavailable', 'This app build is missing Android location permissions. Update the app and try again.')
    case 'OS-PLUG-GLOC-0011':
      return new LocationError('unavailable', 'The location request was invalid. Try again.')
  }
  // Browser numeric codes and message fallback.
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
  if (fix.isApproximate) {
    return new LocationError('inaccurate', 'Approximate location is enabled. In Android app settings, enable Precise location, then refresh.')
  }
  if (fix.accuracyM > maxAccuracyM) {
    return new LocationError('inaccurate', `Location accuracy is about ${Math.ceil(fix.accuracyM)} m. Need ${maxAccuracyM} m or better. Try again with precise location enabled.`)
  }
  return null
}

/** Android exposes separate fine and coarse grants. Never request fine again
 * just because a user chose approximate access. Only an explicit action may
 * open a permission prompt; the OS dialog is not part of the GPS timeout. */
async function androidAccuracy(interactive: boolean, isCurrent: () => boolean): Promise<boolean> {
  let permissions = await Geolocation.checkPermissions()
  if (!isCurrent()) throw new LocationError('unavailable', 'Location request was cancelled.')
  if (permissions.location === 'granted') return true
  if (permissions.coarseLocation === 'granted') return false
  if (permissions.location === 'denied' && permissions.coarseLocation === 'denied') {
    throw new LocationError('denied', 'Location permission was denied. Allow location access in Android app settings, then try again.')
  }
  if (!interactive) throw new LocationError('permission-required', 'Allow location access to find nearby restrooms. Tap the location button to continue.')
  // The location alias requests both fine and coarse in one Android dialog.
  permissions = await Geolocation.requestPermissions({ permissions: ['location'] })
  if (!isCurrent()) throw new LocationError('unavailable', 'Location request was cancelled.')
  if (permissions.location === 'granted') return true
  if (permissions.coarseLocation === 'granted') return false
  throw new LocationError('denied', 'Location permission was denied. Allow location access in Android app settings, then try again.')
}

export async function getCurrentPosition(
  useMock: boolean, interactive = true, isCurrent: () => boolean = () => true,
): Promise<LocationFix> {
  if (appEnvironment.allowDevTools && useMock === true) {
    return { position: { ...MOCK_ORIGIN }, accuracyM: 0, timestamp: Date.now(), isMock: true }
  }

  // No background tracking or cached fixes. Bound the wait at the app layer
  // independently of the native plugin timeout.
  let timer: ReturnType<typeof setTimeout> | undefined
  try {
    const android = Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android'
    const enableHighAccuracy = android ? await androidAccuracy(interactive, isCurrent) : true
    if (!isCurrent()) throw new LocationError('unavailable', 'Location request was cancelled.')
    const pos = await Promise.race([
      Geolocation.getCurrentPosition({ enableHighAccuracy, timeout: 10_000, maximumAge: 0 }),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(normalizeLocationError({ code: 3 })), LOCATION_TIMEOUT_MS)
      }),
    ])
    const { latitude: lat, longitude: lng, accuracy } = pos.coords
    if (!Number.isFinite(lat) || Math.abs(lat) > 90 || !Number.isFinite(lng) || Math.abs(lng) > 180 ||
        !Number.isFinite(accuracy) || accuracy < 0 || !Number.isFinite(pos.timestamp) || pos.timestamp <= 0) {
      throw new LocationError('unavailable', 'The device returned invalid location data. Try again.')
    }
    return {
      position: { lat, lng }, accuracyM: accuracy, timestamp: pos.timestamp, isMock: false,
      ...(android && !enableHighAccuracy ? { isApproximate: true } : {}),
    }
  } catch (error) {
    throw normalizeLocationError(error)
  } finally {
    clearTimeout(timer)
  }
}
