import { defineStore } from 'pinia'
import { computed, ref, watchEffect } from 'vue'
import { usePersistedRef } from '@/composables/usePersistedRef'
import { appEnvironment } from '@/config/environment'
import { mockConfig } from '@/repositories/mock/config'

function useDevFlag(key: string) {
  // Do not even read old development preferences in a demo/release.
  const stored = appEnvironment.allowDevTools ? usePersistedRef(key, true, (value): value is boolean => typeof value === 'boolean') : ref(false)
  return computed({
    get: () => appEnvironment.allowDevTools && stored.value === true,
    set: (value: boolean) => {
      if (appEnvironment.allowDevTools) stored.value = value === true
    },
  })
}

export const useSettingsStore = defineStore('settings', () => {
  /** Fake Makati location and proximity bypass are development-only. */
  const useMockLocation = useDevFlag('taevago.useMockLocation')
  const bypassProximity = useDevFlag('taevago.bypassProximity')
  watchEffect(() => {
    mockConfig.bypassProximity = bypassProximity.value
  }, { flush: 'sync' })
  return { useMockLocation, bypassProximity }
})
