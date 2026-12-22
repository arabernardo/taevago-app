import { useQuery } from '@tanstack/vue-query'
import { computed, type Ref } from 'vue'
import { requireRepositoryAccess } from '@/repositories/access'
import { placeRepo, profileRepo, reviewRepo } from '@/repositories'
import { useFiltersStore } from '@/stores/filters'
import { useLocationStore } from '@/stores/location'
import { LocationError } from '@/services/location'
import type { LatLng } from '@/types'
import type { DuplicateResult } from '@/services/contributionPin'
import { isGeographicCoordinate } from '@/services/geo'
import { EMERGENCY_RADIUS_M } from '@/constants/rules'
import type { EmergencyResult } from '@/services/emergency'
import { availabilityAt, isScheduledOpen } from '@/services/time'

// queryDefaultsFor in main.ts deliberately runs the local demo repository
// offline. Reuse its persistent mock DB; do not cache API responses or
// mistake a fresh local query result for fresh real-world information.
function requireOrigin(origin: LatLng | null): LatLng {
  if (!origin) throw new LocationError('unavailable', 'Get your current location first.')
  return origin
}

export function useNearbyPlaces() {
  const loc = useLocationStore()
  const f = useFiltersStore()
  return useQuery({
    queryKey: computed(() => ['places', 'nearby', loc.position, f.radiusM, { ...f.filters }, f.sort, f.filters.openNow ? loc.clockMinute : null] as const),
    queryFn: ({ queryKey: [, , origin, radiusM, filters, sort] }) =>
      placeRepo.getNearby({ origin: requireOrigin(origin), radiusM, filters, sort }),
    enabled: computed(() => !!loc.position),
    // Keep the previous filter results only if they belong to the same coordinates.
    placeholderData: (previous, query) => {
      const origin = query?.queryKey[2]
      return origin && loc.position && origin.lat === loc.position.lat && origin.lng === loc.position.lng
        ? previous?.filter(p => !f.filters.openNow || isScheduledOpen(availabilityAt(p, new Date(loc.clockMinute)))) : undefined
    },
  })
}

/** Include unknown-hours and currently closed schedules so ranking can re-evaluate without losing alternatives. */
export function useEmergencyCandidates() {
  const loc = useLocationStore()
  return useQuery({
    queryKey: computed(() => ['places', 'emergency', loc.position] as const),
    queryFn: async ({ queryKey: [, , origin] }): Promise<EmergencyResult> => {
      const current = loc.requireEmergencyPosition()
      if (!origin || current.lat !== origin.lat || current.lng !== origin.lng) {
        throw new LocationError('stale', 'Your location changed. Refresh the search.')
      }
      const places = await placeRepo.getNearby({
        origin,
        radiusM: EMERGENCY_RADIUS_M,
        filters: { openNow: false, freeOnly: false, features: [], minScore: 0 },
        sort: 'distance',
      })
      return { origin: { ...origin }, places }
    },
    enabled: computed(() => !loc.emergencyIssue),
    staleTime: 0,
  })
}

export function usePlace(id: Ref<string>) {
  // Details don't depend on GPS; refreshing location must not unmount an open review/report.
  return useQuery({
    queryKey: computed(() => ['places', 'detail', id.value] as const),
    queryFn: ({ queryKey: [, , placeId] }) => placeRepo.getById(placeId, null),
    enabled: computed(() => !!id.value),
  })
}

export function useReviews(placeId: Ref<string>) {
  return useQuery({
    queryKey: computed(() => ['reviews', placeId.value]),
    queryFn: () => reviewRepo.listByPlace(placeId.value),
    enabled: computed(() => !!placeId.value),
  })
}

/** Always search near the proposed restroom, not near the contributor's GPS dot. */
export function useDuplicateCheck(name: Readonly<Ref<string>>, pin: Readonly<Ref<LatLng | null>>) {
  return useQuery({
    queryKey: computed(() => ['places', 'duplicates', pin.value, name.value.trim()] as const),
    queryFn: async ({ queryKey: [, , origin, placeName] }): Promise<DuplicateResult> => {
      if (!isGeographicCoordinate(origin)) throw new LocationError('unavailable', 'Choose a valid restroom location.')
      const target = { ...origin }
      return { pin: target, name: placeName, places: await placeRepo.findPossibleDuplicates(target, placeName) }
    },
    enabled: computed(() => isGeographicCoordinate(pin.value) && name.value.trim().length >= 3),
  })
}

export function useMe() {
  return useQuery({ queryKey: ['me', requireRepositoryAccess() ?? 'fixture'], queryFn: () => profileRepo.getMe() })
}
