import { Capacitor } from '@capacitor/core'
import { onScopeDispose, ref, watch, type Ref } from 'vue'

/** Lightweight, non-sensitive preferences only. Never persist auth tokens,
 * GPS fixes, or account data here. Native writes are serialized. */
export function usePersistedRef<T>(
  key: string, initial: T, valid: (value: unknown) => value is T,
  restore: (value: T) => T = value => value,
): Ref<T> {
  function parse(raw: string | null): T | undefined {
    try {
      const value: unknown = raw === null ? undefined : JSON.parse(raw)
      return valid(value) ? value : undefined
    } catch { return undefined }
  }
  function localRead() {
    try { return parse(localStorage.getItem(key)) } catch { return undefined }
  }
  function localWrite(value: T) {
    try { localStorage.setItem(key, JSON.stringify(value)) } catch { /* memory only */ }
  }
  const native = Capacitor.isNativePlatform()
  const local = localRead()
  const r = ref(local === undefined ? initial : restore(local)) as Ref<T>
  let disposed = false
  let changed = false
  let hydrating = false
  let queue = Promise.resolve()

  function persist(value: T) {
    if (!native) { localWrite(value); return }
    queue = queue.then(async () => {
      try {
        const { Preferences } = await import('@capacitor/preferences')
        await Preferences.set({ key, value: JSON.stringify(value) })
      } catch { localWrite(value) }
    })
  }
  watch(r, value => {
    if (hydrating || !valid(value)) return
    changed = true
    persist(value)
  }, { flush: 'sync' })
  if (native) {
    void (async () => {
      try {
        const { Preferences } = await import('@capacitor/preferences')
        const { value } = await Preferences.get({ key })
        if (disposed || changed) return
        const stored = parse(value)
        if (stored !== undefined) {
          hydrating = true
          try { r.value = restore(stored) } finally { hydrating = false }
        } else if (value === null && local !== undefined) {
          persist(local) // migrate only a valid value, without deleting the old one
        }
      } catch { /* existing local fallback remains usable */ }
    })()
  }
  onScopeDispose(() => { disposed = true })
  return r
}
