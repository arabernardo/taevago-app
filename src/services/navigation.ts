import { Capacitor } from '@capacitor/core'
import { AppLauncher } from '@capacitor/app-launcher'
import { isGeographicCoordinate } from '@/services/geo'
import type { LatLng } from '@/types'

/** Google Maps URL, not a metered routing API. Let Maps choose or ask for
 * its origin; Taevago does not put its GPS fix, place name or user info in the link.
 */
export function walkingDirectionsUrl(destination: LatLng | null | undefined): string | null {
  if (!isGeographicCoordinate(destination)) return null
  const url = new URL('https://www.google.com/maps/dir/')
  url.searchParams.set('api', '1')
  url.searchParams.set('destination', `${destination.lat},${destination.lng}`)
  url.searchParams.set('travelmode', 'walking')
  return url.toString()
}

export function usesNativeNavigation(): boolean {
  return Capacitor.isNativePlatform()
}

/** Let Android resolve the universal HTTPS URL to Maps or a browser, without
 * querying installed packages. Web/PWA use a normal HTTPS anchor instead.
 * completed only confirms an external activity was launched, not that Maps
 * loaded a route or that the user reached the destination.
 */
export async function openNativeWalkingDirections(destination: LatLng): Promise<boolean> {
  const url = walkingDirectionsUrl(destination)
  if (!url || !usesNativeNavigation()) return false
  try {
    const result = await AppLauncher.openUrl({ url })
    return result.completed === true
  } catch {
    return false
  }
}
