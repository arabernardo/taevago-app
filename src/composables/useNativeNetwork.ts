import { Capacitor, type PluginListenerHandle } from '@capacitor/core'
import { onlineManager } from '@tanstack/vue-query'
import { onMounted, onScopeDispose } from 'vue'
import { isDeviceOnline, nativeConnected } from '@/services/connectivity'

/** One native network subscription for the app; keep browser events as fallback. */
export function useNativeNetwork(onReconnect: () => void) {
  let disposed = false
  let listener: PluginListenerHandle | undefined
  let revision = 0

  function apply(connected: boolean) {
    if (disposed) return
    const wasOnline = isDeviceOnline()
    nativeConnected.value = connected
    onlineManager.setOnline(connected)
    if (!wasOnline && connected) onReconnect()
  }

  async function refresh() {
    if (!listener || disposed) return
    const started = ++revision
    try {
      const { Network } = await import('@capacitor/network')
      const status = await Network.getStatus()
      if (!disposed && revision === started) apply(status.connected)
    } catch { /* retain the last known state / browser fallback */ }
  }

  async function start() {
    try {
      const { Network } = await import('@capacitor/network')
      if (disposed) return
      const handle = await Network.addListener('networkStatusChange', status => {
        if (disposed) return
        revision++
        apply(status.connected)
      })
      if (disposed) { await handle.remove(); return }
      listener = handle
      // Initial read must not override a newer event.
      await refresh()
    } catch { /* browser connectivity remains the fallback */ }
  }
  function alignBrowserEvent() {
    if (nativeConnected.value !== null) onlineManager.setOnline(nativeConnected.value)
  }
  if (Capacitor.getPlatform() === 'android') {
    onMounted(() => {
      window.addEventListener('online', alignBrowserEvent)
      window.addEventListener('offline', alignBrowserEvent)
      void start()
    })
    onScopeDispose(() => {
      disposed = true
      revision++
      window.removeEventListener('online', alignBrowserEvent)
      window.removeEventListener('offline', alignBrowserEvent)
      if (listener) void listener.remove().catch(() => {})
      nativeConnected.value = null
      onlineManager.setOnline(navigator.onLine !== false)
    })
  }
  return { refresh }
}
