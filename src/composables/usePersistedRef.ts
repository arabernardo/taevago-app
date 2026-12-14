import { ref, watch, type Ref } from 'vue'

export function usePersistedRef<T>(key: string, initial: T): Ref<T> {
  let start = initial
  try {
    const raw = localStorage.getItem(key)
    if (raw !== null) start = JSON.parse(raw) as T
  } catch {
    /* ignore */
  }
  const r = ref(start) as Ref<T>
  watch(r, (v) => {
    try {
      localStorage.setItem(key, JSON.stringify(v))
    } catch {
      /* ignore */
    }
  })
  return r
}
