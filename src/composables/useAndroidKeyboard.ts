import { Capacitor } from '@capacitor/core'
import { onMounted, onScopeDispose } from 'vue'

/** Scroll only as far as needed to reveal an editable field in its content. */
export function keyboardScrollDelta(top: number, bottom: number, visibleTop: number, visibleBottom: number): number {
  if (visibleBottom <= visibleTop) return 0
  const padding = Math.min(12, (visibleBottom - visibleTop) / 4)
  const upper = visibleTop + padding
  const lower = visibleBottom - padding
  if (top < upper || bottom - top > lower - upper) return top - upper
  if (bottom > lower) return bottom - lower
  return 0
}

const EDITABLE = 'ion-input, ion-textarea, textarea, input:not([type]), input[type=text], input[type=email], input[type=password], input[type=number], input[type=search], input[type=tel], input[type=url]'

export function useAndroidKeyboard() {
  if (Capacitor.getPlatform() !== 'android') return
  let timer: ReturnType<typeof setTimeout> | undefined
  const viewport = window.visualViewport
  function reveal() {
    const field = document.activeElement
    if (!(field instanceof HTMLElement) || !field.matches(EDITABLE)) return
    const content = field.closest('ion-content')
    if (!content || content.closest('.ion-page-hidden, [aria-hidden="true"]')) return
    const rect = field.getBoundingClientRect()
    if (!rect.width || !rect.height) return
    const bounds = content.getBoundingClientRect()
    const viewportTop = viewport?.offsetTop ?? 0
    const viewportBottom = viewportTop + (viewport?.height ?? window.innerHeight)
    const delta = keyboardScrollDelta(rect.top, rect.bottom, Math.max(bounds.top, viewportTop), Math.min(bounds.bottom, viewportBottom))
    if (delta && typeof content.scrollByPoint === 'function') void content.scrollByPoint(0, delta, 0).catch(() => {})
  }
  // Wait for the native resize and Ionic's own input scroll assist to settle.
  function schedule() {
    clearTimeout(timer)
    timer = setTimeout(reveal, 180)
  }
  onMounted(() => {
    document.addEventListener('focusin', schedule)
    window.addEventListener('resize', schedule)
    viewport?.addEventListener('resize', schedule)
  })
  onScopeDispose(() => {
    clearTimeout(timer)
    document.removeEventListener('focusin', schedule)
    window.removeEventListener('resize', schedule)
    viewport?.removeEventListener('resize', schedule)
  })
}
