import { computed, onMounted, onUnmounted, ref } from 'vue'
import { nativeConnected } from '@/services/connectivity'

/** A browser connectivity hint, not a guarantee that a remote service works. */
export function useNetwork() {
  const offline = ref(navigator.onLine === false)
  function refresh() {
    offline.value = navigator.onLine === false
  }
  function onVisibilityChange() {
    if (document.visibilityState === 'visible') refresh()
  }

  onMounted(() => {
    window.addEventListener('online', refresh)
    window.addEventListener('offline', refresh)
    window.addEventListener('pageshow', refresh)
    document.addEventListener('visibilitychange', onVisibilityChange)
    refresh()
  })
  onUnmounted(() => {
    window.removeEventListener('online', refresh)
    window.removeEventListener('offline', refresh)
    window.removeEventListener('pageshow', refresh)
    document.removeEventListener('visibilitychange', onVisibilityChange)
  })

  return { offline: computed(() => nativeConnected.value === null ? offline.value : !nativeConnected.value) }
}
