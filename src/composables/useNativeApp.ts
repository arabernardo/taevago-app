import { App } from '@capacitor/app'
import { Capacitor, type PluginListenerHandle } from '@capacitor/core'
import { onMounted, onScopeDispose } from 'vue'

type ResumeTasks = {
  reconcileSession: () => Promise<void>
  canUseLocation: () => boolean
  refreshLocation: () => Promise<void>
}

/** One foreground transition, one session check, then a non-interactive GPS
 * refresh if access is still allowed. Native state is authoritative once known. */
export function useNativeApp(tasks: ResumeTasks) {
  const android = Capacitor.getPlatform() === 'android'
  let foreground = document.visibilityState !== 'hidden'
  let nativeStateKnown = false
  let disposed = false
  let epoch = 0
  let pendingEpoch: number | undefined
  let nativeEvents = 0
  let listener: PluginListenerHandle | undefined

  function isForeground() { return !disposed && foreground }

  function resume() {
    if (!isForeground() || pendingEpoch === epoch) return
    const current = epoch
    pendingEpoch = current
    const isCurrent = () => isForeground() && epoch === current
    void Promise.resolve().then(async () => {
      if (!isCurrent()) return
      await tasks.reconcileSession()
      // Authentication or foreground state may have changed while awaiting it.
      if (isCurrent() && tasks.canUseLocation()) await tasks.refreshLocation()
    }).catch(() => {
      if (isCurrent()) console.warn('Could not complete foreground refresh.')
    }).finally(() => {
      if (pendingEpoch === current) pendingEpoch = undefined
    })
  }

  function setForeground(active: boolean) {
    if (disposed || foreground === active) return
    foreground = active
    epoch++
    if (active) resume()
  }

  function onVisibilityChange() {
    if (!nativeStateKnown) setForeground(document.visibilityState !== 'hidden')
  }

  function onPageShow(event: PageTransitionEvent) {
    if (!event.persisted || nativeStateKnown || document.visibilityState === 'hidden') return
    setForeground(true)
    resume() // bfcache restoration can happen without a visibility transition
  }

  async function remove(handle: PluginListenerHandle) {
    try { await handle.remove() } catch { /* no further work on a disposed scope */ }
  }

  async function registerNative() {
    try {
      const handle = await App.addListener('appStateChange', ({ isActive }) => {
        if (disposed) return
        nativeEvents++
        nativeStateKnown = true
        setForeground(isActive)
      })
      if (disposed) { await remove(handle); return }
      listener = handle
      // Read initial state, but never overwrite a newer native event with it.
      const revision = nativeEvents
      const state = await App.getState()
      if (!disposed && nativeEvents === revision) {
        nativeStateKnown = true
        setForeground(state.isActive)
      }
    } catch {
      // Browser visibility remains the fallback until native state is known.
      if (!disposed) console.warn('Native app state unavailable.')
    }
  }

  onMounted(() => {
    document.addEventListener('visibilitychange', onVisibilityChange)
    window.addEventListener('pageshow', onPageShow)
    if (android) void registerNative()
  })
  onScopeDispose(() => {
    disposed = true
    epoch++
    document.removeEventListener('visibilitychange', onVisibilityChange)
    window.removeEventListener('pageshow', onPageShow)
    if (listener) void remove(listener)
  })

  return { isForeground }
}
