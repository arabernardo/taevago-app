import { computed, onScopeDispose, shallowReactive, watch } from 'vue'

// Each mounted editor owns its own lock. Ionic can keep inactive pages mounted,
// so an unsaved draft remains protected even after the user switches tabs.
const blockers = shallowReactive(new Set<symbol>())
export const hasUpdateBlockers = computed(() => blockers.size > 0)

export function useUpdateBlocker(blocked: () => boolean) {
  const token = Symbol('update-blocker')
  const stop = watch(blocked, value => {
    if (value) blockers.add(token)
    else blockers.delete(token)
  }, { immediate: true, flush: 'sync' })
  onScopeDispose(() => {
    stop()
    blockers.delete(token)
  })
}
