import { Geolocation } from '@capacitor/geolocation'
import { appEnvironment } from '@/config/environment'
import type { LatLng } from '@/types'

/** Pretend position used when "Use mock location" is on (Makati area, same as the mock places). */
export const MOCK_ORIGIN: LatLng = { lat: 14.5547, lng: 121.0244 }

export async function getCurrentPosition(useMock: boolean): Promise<LatLng> {
  if (appEnvironment.allowDevTools && useMock === true) return MOCK_ORIGIN
  // Works in the browser and on device. Foreground ("when in use") permission only.
  const pos = await Geolocation.getCurrentPosition({ enableHighAccuracy: true, timeout: 10000 })
  return { lat: pos.coords.latitude, lng: pos.coords.longitude }
}
