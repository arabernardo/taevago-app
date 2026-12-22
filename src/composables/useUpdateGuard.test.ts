import { describe, expect, it } from 'vitest'
import { effectScope, ref } from 'vue'
import { hasUpdateBlockers, useUpdateBlocker } from './useUpdateGuard'

describe('contribution update locks', () => {
  it('keeps the lock until all independent editor scopes are cleared or destroyed', () => {
    const draft = ref(false)
    const modal = ref(false)
    const addScope = effectScope()
    const modalScope = effectScope()
    try {
      addScope.run(() => useUpdateBlocker(() => draft.value))
      modalScope.run(() => useUpdateBlocker(() => modal.value))
      expect(hasUpdateBlockers.value).toBe(false)
      draft.value = true
      modal.value = true
      expect(hasUpdateBlockers.value).toBe(true)
      modal.value = false
      expect(hasUpdateBlockers.value).toBe(true)
      addScope.stop()
      expect(hasUpdateBlockers.value).toBe(false)
      modal.value = true
      expect(hasUpdateBlockers.value).toBe(true)
    } finally {
      addScope.stop()
      modalScope.stop()
    }
    expect(hasUpdateBlockers.value).toBe(false)
  })
})
