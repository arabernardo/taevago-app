import { defineStore } from 'pinia'
import { ref, watch } from 'vue'
import { getCurrentPosition } from '@/services/location'
import type { LatLng } from '@/types'
import { useSettingsStore } from './settings'

export const useLocationStore = defineStore('location', () => {
  const settings = useSettingsStore()
  const position = ref<LatLng | null>(null)
  const loading = ref(false)
  const error = ref<string | null>(null)

  async function refresh() {
    loading.value = true
    error.value = null
    try {
      position.value = await getCurrentPosition(settings.useMockLocation)
    } catch {
      error.value = 'We could not get your location. Please allow location access and try again.'
    } finally {
      loading.value = false
    }
  }

  async function ensure() {
    if (!position.value && !loading.value) await refresh()
  }

  watch(() => settings.useMockLocation, refresh)
  return { position, loading, error, refresh, ensure }
})
