import { defineStore } from 'pinia'
import { watchEffect } from 'vue'
import { usePersistedRef } from '@/composables/usePersistedRef'
import { mockConfig } from '@/repositories/mock/config'

export const useSettingsStore = defineStore('settings', () => {
  /** Use the fake Makati position instead of real GPS, so mock places are always around you. */
  const useMockLocation = usePersistedRef('taevago.useMockLocation', true)
  /** Skip the 150 m rule while developing. Turn off to test the real rule. */
  const bypassProximity = usePersistedRef('taevago.bypassProximity', true)
  watchEffect(() => {
    mockConfig.bypassProximity = bypassProximity.value
  })
  return { useMockLocation, bypassProximity }
})
