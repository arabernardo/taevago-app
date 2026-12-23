import { defineStore } from 'pinia'
import { computed, onScopeDispose, shallowRef, ref, watch } from 'vue'
import {
  CONTRIBUTION_MAX_ACCURACY_M, EMERGENCY_MAX_ACCURACY_M, getCurrentPosition,
  locationIssue, LocationError, normalizeLocationError,
} from '@/services/location'
import type { LocationFix } from '@/types'
import { useSettingsStore } from './settings'

export const useLocationStore = defineStore('location', () => {
  const settings = useSettingsStore()
  const fix = shallowRef<LocationFix | null>(null)
  const position = computed(() => fix.value?.position ?? null)
  const loading = ref(false)
  const failure = shallowRef<LocationError | null>(null)
  const error = computed(() => failure.value?.message ?? null)
  const permissionNeeded = computed(() => failure.value?.code === 'permission-required')
  const now = ref(Date.now())
  // Shared minute tick for schedules; no additional device location request.
  const clockMinute = computed(() => Math.floor(now.value / 60_000) * 60_000)

  // Refresh the age indicator, not the GPS. No continuous location polling.
  const clock = setInterval(() => { now.value = Date.now() }, 1000)
  onScopeDispose(() => {
    clearInterval(clock)
    generation++
    pending = null
  })

  function issue(maxAccuracyM: number, at = now.value) {
    if (loading.value) return new LocationError('loading', 'Refreshing your location…')
    return failure.value ?? locationIssue(fix.value, maxAccuracyM, at)
  }

  const contributionIssue = computed(() => issue(CONTRIBUTION_MAX_ACCURACY_M)?.message ?? null)
  const emergencyIssue = computed(() => issue(EMERGENCY_MAX_ACCURACY_M)?.message ?? null)

  let generation = 0
  let pending: Promise<void> | null = null

  function clear() {
    generation++
    pending = null
    fix.value = null
    failure.value = null
    loading.value = false
  }

  function refresh(interactive = true): Promise<void> {
    if (pending) return pending
    const request = ++generation
    const useMock = settings.useMockLocation
    loading.value = true
    failure.value = null
    now.value = Date.now()

    pending = (async () => {
      try {
        const sample = await getCurrentPosition(useMock, interactive, () => request === generation)
        if (request === generation) fix.value = sample
      } catch (e) {
        if (request === generation) {
          fix.value = null
          failure.value = normalizeLocationError(e)
        }
      } finally {
        if (request === generation) {
          now.value = Date.now()
          loading.value = false
          pending = null
        }
      }
    })()
    return pending
  }

  function ensure(): Promise<void> {
    if (pending) return pending
    if (issue(EMERGENCY_MAX_ACCURACY_M, Date.now())) return refresh(false)
    return Promise.resolve()
  }

  // Recheck the actual clock at the action boundary, even if the UI timer was suspended.
  function requireContributionPosition() {
    const problem = issue(CONTRIBUTION_MAX_ACCURACY_M, Date.now())
    if (problem || !fix.value) throw problem ?? new LocationError('unavailable', 'Get your current location first.')
    return { ...fix.value.position }
  }

  function requireEmergencyPosition() {
    const problem = issue(EMERGENCY_MAX_ACCURACY_M, Date.now())
    if (problem || !fix.value) throw problem ?? new LocationError('unavailable', 'Get your current location first.')
    return { ...fix.value.position }
  }

  watch(() => settings.useMockLocation, () => {
    // Do not let an older real/mock request overwrite the new setting.
    generation++
    pending = null
    fix.value = null
    void refresh()
  }, { flush: 'sync' })

  return { fix, position, loading, error, permissionNeeded, contributionIssue, emergencyIssue, clockMinute, refresh, ensure, clear,
    requireContributionPosition, requireEmergencyPosition }
})
