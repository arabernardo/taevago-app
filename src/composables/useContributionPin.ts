import { computed, ref, shallowRef, type Ref } from 'vue'
import { isMapCoordinate } from '@/config/map'
import { assertContributionProximity } from '@/services/contributionPin'
import { errorMessage } from '@/services/errors'
import { haversineM, isGeographicCoordinate } from '@/services/geo'
import type { LatLng } from '@/types'

/** An unconfirmed map tap is only a draft. GPS mode remains the default/fallback. */
export function useContributionPin(
  position: Readonly<Ref<LatLng | null>>,
  gpsIssue: Readonly<Ref<string | null>>,
  bypass: Readonly<Ref<boolean>>,
) {
  const confirmed = shallowRef<LatLng | null>(null)
  const draft = shallowRef<LatLng | null>(null)
  const editing = ref(false)
  const pin = computed(() => confirmed.value ?? position.value)

  function issue(target: LatLng | null) {
    if (gpsIssue.value) return gpsIssue.value
    if (!isGeographicCoordinate(position.value) || !isGeographicCoordinate(target)) return 'Get your current location first.'
    try {
      assertContributionProximity(position.value, target, bypass.value)
      return null
    } catch (error) {
      return errorMessage(error)
    }
  }
  function distance(target: LatLng | null) {
    return isGeographicCoordinate(position.value) && isGeographicCoordinate(target)
      ? Math.ceil(haversineM(position.value, target)) : null
  }
  const pinIssue = computed(() => issue(pin.value))
  const draftIssue = computed(() => issue(draft.value))
  const pinDistance = computed(() => distance(pin.value))
  const draftDistance = computed(() => distance(draft.value))
  const canOpen = computed(() => !!position.value && isMapCoordinate(position.value) && !gpsIssue.value)

  function open() {
    if (!canOpen.value || !pin.value) return
    // GPS may update while editing; never overwrite a manually positioned draft.
    draft.value = { ...pin.value }
    editing.value = true
  }
  function pick(point: LatLng) {
    if (editing.value && isMapCoordinate(point)) draft.value = { ...point }
  }
  function cancel() {
    editing.value = false
    draft.value = null
  }
  function confirm() {
    if (!editing.value || !draft.value || draftIssue.value) return false
    confirmed.value = { ...draft.value }
    cancel()
    return true
  }
  function useGps() {
    confirmed.value = null
    cancel()
  }
  return { confirmed, draft, editing, pin, pinIssue, draftIssue, pinDistance, draftDistance, canOpen,
    open, pick, cancel, confirm, useGps }
}
