import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createApp, h, nextTick, reactive, type App } from 'vue'
import WalkingDirectionsButton from './WalkingDirectionsButton.vue'
import { walkingDirectionsUrl } from '@/services/navigation'

const { native, openUrl } = vi.hoisted(() => ({ native: vi.fn(), openUrl: vi.fn() }))
vi.mock('@capacitor/core', () => ({ Capacitor: { isNativePlatform: native } }))
vi.mock('@capacitor/app-launcher', () => ({ AppLauncher: { openUrl } }))
vi.mock('@ionic/vue', async () => {
  const { defineComponent, h } = await import('vue')
  return {
    IonButton: defineComponent({
      props: { href: String, disabled: Boolean },
      setup(props, { slots }) {
        return () => props.href
          ? h('a', { href: props.href, 'aria-disabled': props.disabled }, slots.default?.())
          : h('button', { disabled: props.disabled }, slots.default?.())
      },
    }),
    IonIcon: defineComponent({ setup() { return () => h('span') } }),
  }
})
const point = { lat: 14.55, lng: 121.02 }
let app: App | undefined
let root: HTMLElement
beforeEach(() => {
  root = document.createElement('div')
  document.body.append(root)
  native.mockReset().mockReturnValue(false)
  openUrl.mockReset().mockResolvedValue({ completed: true })
})
afterEach(() => {
  app?.unmount()
  app = undefined
  root.remove()
})

function mount(beforeOpen?: () => boolean) {
  const props = reactive({ destination: point, beforeOpen })
  app = createApp({ setup: () => () => h(WalkingDirectionsButton, props) })
  app.mount(root)
  return props
}

function activation(element: HTMLElement) {
  const event = new MouseEvent('click', { bubbles: true, cancelable: true })
  element.dispatchEvent(event)
  return event
}

describe('Walking directions button', () => {
  it('creates a direct web/PWA link and warns that sample pins are not for real navigation', async () => {
    const props = mount()
    const link = root.querySelector('a')!
    expect(link.getAttribute('href')).toBe(walkingDirectionsUrl(point))
    expect(link.getAttribute('target')).toBe('_blank')
    expect(link.getAttribute('rel')).toBe('noopener noreferrer')
    expect(root.textContent).toContain('Sample pin, not for real navigation.')
    props.destination = { lat: 14.56, lng: 121.03 }
    await nextTick()
    expect(link.getAttribute('href')).toBe(walkingDirectionsUrl(props.destination))
    expect(openUrl).not.toHaveBeenCalled()
  })

  it('cancels web link activation when the emergency GPS guard fails', () => {
    const guard = vi.fn(() => false)
    mount(guard)
    expect(activation(root.querySelector('a')!).defaultPrevented).toBe(true)
    expect(guard).toHaveBeenCalledOnce()
    expect(openUrl).not.toHaveBeenCalled()
  })

  it('cancels a web link even if a guard unexpectedly throws', () => {
    mount(() => { throw new Error('Guard unavailable') })
    expect(activation(root.querySelector('a')!).defaultPrevented).toBe(true)
  })

  it('disables invalid destinations without exposing a link', async () => {
    const props = mount()
    props.destination = { lat: NaN, lng: 121 }
    await nextTick()
    expect(root.querySelector('a')).toBeNull()
    expect(root.querySelector('button')?.disabled).toBe(true)
    expect(root.textContent).toContain('invalid location')
  })

  it('uses the native launcher rather than an anchor, with a pending tap guard', async () => {
    native.mockReturnValue(true)
    let resolve!: (value: { completed: boolean }) => void
    openUrl.mockImplementationOnce(() => new Promise(yes => { resolve = yes }))
    mount()
    expect(root.querySelector('a')).toBeNull()
    const button = root.querySelector('button')!
    activation(button)
    activation(button)
    await nextTick()
    expect(button.disabled).toBe(true)
    expect(openUrl).toHaveBeenCalledOnce()
    expect(openUrl).toHaveBeenCalledWith({ url: walkingDirectionsUrl(point) })
    resolve({ completed: true })
    await vi.waitFor(() => expect(button.disabled).toBe(false))
    expect(root.querySelector('input')).toBeNull()
  })

  it('does not hand off a stale emergency candidate on native', () => {
    native.mockReturnValue(true)
    const guard = vi.fn(() => false)
    mount(guard)
    expect(activation(root.querySelector('button')!).defaultPrevented).toBe(true)
    expect(guard).toHaveBeenCalledOnce()
    expect(openUrl).not.toHaveBeenCalled()
  })

  it('provides a selectable link and retry after a native launch failure', async () => {
    native.mockReturnValue(true)
    openUrl.mockResolvedValueOnce({ completed: false })
    mount()
    activation(root.querySelector('button')!)
    await vi.waitFor(() => expect(root.querySelector('input')?.value).toBe(walkingDirectionsUrl(point)))
    expect(root.textContent).toContain('Could not open Google Maps')
    const input = root.querySelector('input')!
    expect(input.readOnly).toBe(true)
    activation(root.querySelector('button')!)
    await vi.waitFor(() => expect(root.querySelector('input')).toBeNull())
    expect(openUrl).toHaveBeenCalledTimes(2)
  })

  it('copies the failed launch link using the device clipboard', async () => {
    native.mockReturnValue(true)
    const writeText = vi.fn().mockResolvedValue(undefined)
    const previous = Object.getOwnPropertyDescriptor(navigator, 'clipboard')
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } })
    try {
      openUrl.mockRejectedValueOnce(new Error('No activity'))
      mount()
      activation(root.querySelector('button')!)
      await vi.waitFor(() => expect(root.querySelector('input')).not.toBeNull())
      const copy = [...root.querySelectorAll('button')].find(b => b.textContent?.includes('Copy link'))!
      activation(copy)
      await vi.waitFor(() => expect(root.textContent).toContain('Link copied.'))
      expect(writeText).toHaveBeenCalledWith(walkingDirectionsUrl(point))
    } finally {
      if (previous) Object.defineProperty(navigator, 'clipboard', previous)
      else Reflect.deleteProperty(navigator, 'clipboard')
    }
  })

  it('selects the link for manual copying if the clipboard is unavailable', async () => {
    native.mockReturnValue(true)
    const previous = Object.getOwnPropertyDescriptor(navigator, 'clipboard')
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: vi.fn().mockRejectedValue(new Error('Denied')) } })
    try {
      openUrl.mockResolvedValueOnce({ completed: false })
      mount()
      activation(root.querySelector('button')!)
      await vi.waitFor(() => expect(root.querySelector('input')).not.toBeNull())
      activation([...root.querySelectorAll('button')].find(b => b.textContent?.includes('Copy link'))!)
      await vi.waitFor(() => expect(root.textContent).toContain('Link selected.'))
      const input = root.querySelector('input')!
      expect(input.selectionStart).toBe(0)
      expect(input.selectionEnd).toBe(input.value.length)
      expect(document.activeElement).toBe(input)
    } finally {
      if (previous) Object.defineProperty(navigator, 'clipboard', previous)
      else Reflect.deleteProperty(navigator, 'clipboard')
    }
  })

  it('checks the emergency guard again before copying a failed link', async () => {
    native.mockReturnValue(true)
    openUrl.mockResolvedValueOnce({ completed: false })
    const guard = vi.fn().mockReturnValueOnce(true).mockReturnValue(false)
    mount(guard)
    activation(root.querySelector('button')!)
    await vi.waitFor(() => expect(root.querySelector('input')).not.toBeNull())
    activation([...root.querySelectorAll('button')].find(b => b.textContent?.includes('Copy link'))!)
    expect(guard).toHaveBeenCalledTimes(2)
    expect(root.textContent).not.toContain('Link copied.')
    expect(root.textContent).not.toContain('Link selected.')
  })

  it('does not display a failed previous destination after switching options', async () => {
    native.mockReturnValue(true)
    let resolve!: (value: { completed: boolean }) => void
    openUrl.mockImplementationOnce(() => new Promise(yes => { resolve = yes }))
    const props = mount()
    activation(root.querySelector('button')!)
    props.destination = { lat: 14.56, lng: 121.03 }
    await nextTick()
    resolve({ completed: false })
    await vi.waitFor(() => expect(root.querySelector('button')?.disabled).toBe(false))
    expect(root.querySelector('input')).toBeNull()
  })
})
