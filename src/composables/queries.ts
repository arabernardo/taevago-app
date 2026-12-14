import { keepPreviousData, useQuery } from '@tanstack/vue-query'
import { computed, type Ref } from 'vue'
import { placeRepo, profileRepo, reviewRepo } from '@/repositories'
import { useFiltersStore } from '@/stores/filters'
import { useLocationStore } from '@/stores/location'

export function useNearbyPlaces() {
  const loc = useLocationStore()
  const f = useFiltersStore()
  return useQuery({
    queryKey: computed(() => ['places', 'nearby', loc.position, f.radiusM, { ...f.filters }, f.sort]),
    queryFn: () =>
      placeRepo.getNearby({ origin: loc.position!, radiusM: f.radiusM, filters: { ...f.filters }, sort: f.sort }),
    enabled: computed(() => !!loc.position),
    placeholderData: keepPreviousData,
  })
}

/** Emergency mode ignores the user's filters: it looks wider and only wants places open right now. */
export function useEmergencyCandidates() {
  const loc = useLocationStore()
  return useQuery({
    queryKey: computed(() => ['places', 'emergency', loc.position]),
    queryFn: () =>
      placeRepo.getNearby({
        origin: loc.position!,
        radiusM: 3000,
        filters: { openNow: true, freeOnly: false, features: [], minScore: 0 },
        sort: 'distance',
      }),
    enabled: computed(() => !!loc.position),
    staleTime: 0,
  })
}

export function usePlace(id: Ref<string>) {
  const loc = useLocationStore()
  return useQuery({
    queryKey: computed(() => ['places', 'detail', id.value, loc.position]),
    queryFn: () => placeRepo.getById(id.value, loc.position!),
    enabled: computed(() => !!loc.position && !!id.value),
  })
}

export function useReviews(placeId: Ref<string>) {
  return useQuery({
    queryKey: computed(() => ['reviews', placeId.value]),
    queryFn: () => reviewRepo.listByPlace(placeId.value),
    enabled: computed(() => !!placeId.value),
  })
}

export function useDuplicateCheck(name: Ref<string>) {
  const loc = useLocationStore()
  return useQuery({
    queryKey: computed(() => ['places', 'duplicates', loc.position, name.value]),
    queryFn: () => placeRepo.findPossibleDuplicates(loc.position!, name.value),
    enabled: computed(() => !!loc.position && name.value.trim().length >= 3),
  })
}

export function useMe() {
  return useQuery({ queryKey: ['me'], queryFn: () => profileRepo.getMe() })
}
