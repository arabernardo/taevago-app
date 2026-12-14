import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import type { PlaceFilters, SortKey } from '@/types'

export const RADIUS_OPTIONS = [300, 500, 1000, 2000] as const
export const defaultFilters = (): PlaceFilters => ({ openNow: false, freeOnly: false, features: [], minScore: 0 })

export const useFiltersStore = defineStore('filters', () => {
  const filters = ref<PlaceFilters>(defaultFilters())
  const radiusM = ref<number>(1000)
  const sort = ref<SortKey>('distance')

  const activeCount = computed(
    () =>
      Number(filters.value.openNow) + Number(filters.value.freeOnly) + filters.value.features.length + Number(filters.value.minScore > 0),
  )

  function apply(f: PlaceFilters, radius: number, s: SortKey) {
    filters.value = { ...f, features: [...f.features] }
    radiusM.value = radius
    sort.value = s
  }
  function reset() {
    apply(defaultFilters(), 1000, 'distance')
  }
  return { filters, radiusM, sort, activeCount, apply, reset }
})
