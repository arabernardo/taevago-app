import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createApp, type App } from 'vue'
import { keyboardScrollDelta, useAndroidKeyboard } from './useAndroidKeyboard'

const platform = vi.hoisted(() => vi.fn(() => 'android'))
vi.mock('@capacitor/core', () => ({ Capacitor: { getPlatform: platform } }))

describe('Android keyboard scroll calculation', () => {
  it('does not move a visible field', () => expect(keyboardScrollDelta(40, 80, 20, 200)).toBe(0))
  it('moves a hidden lower field above the keyboard', () => expect(keyboardScrollDelta(160, 220, 20, 200)).toBe(32))
  it('moves a field above the visible content downward', () => expect(keyboardScrollDelta(0, 40, 20, 200)).toBe(-32))
  it('aligns a very tall field to the visible top', () => expect(keyboardScrollDelta(60, 350, 20, 200)).toBe(28))
  it('does not scroll a collapsed viewport', () => expect(keyboardScrollDelta(40, 80, 100, 100)).toBe(0))
})

describe('native input visibility', () => {
  let app: App | undefined
  let root: HTMLElement
  let content: HTMLElement
  let input: HTMLInputElement
  const scroll = vi.fn(async () => {})
  const rect = (top: number, bottom: number) => ({ top, bottom, width: 100, height: bottom - top }) as DOMRect
  beforeEach(() => {
    vi.useFakeTimers()
    platform.mockReturnValue('android')
    scroll.mockClear()
    root = document.createElement('div')
    document.body.append(root)
    content = document.createElement('ion-content')
    input = document.createElement('input')
    content.append(input)
    document.body.append(content)
    Object.assign(content, { scrollByPoint: scroll })
    vi.spyOn(content, 'getBoundingClientRect').mockReturnValue(rect(20, 200))
    vi.spyOn(input, 'getBoundingClientRect').mockReturnValue(rect(160, 220))
  })
  afterEach(() => {
    app?.unmount()
    app = undefined
    root.remove()
    content.remove()
    vi.useRealTimers()
    vi.restoreAllMocks()
  })
  function mount() { app = createApp({ setup() { useAndroidKeyboard(); return () => null } }); app.mount(root) }
  it('coalesces resize and focus, scrolling only the containing Ionic content', () => {
    mount()
    input.focus()
    window.dispatchEvent(new Event('resize'))
    vi.advanceTimersByTime(180)
    expect(scroll).toHaveBeenCalledOnce()
    expect(scroll).toHaveBeenCalledWith(0, 32, 0)
  })
  it('does not scroll web/PWA or hidden retained pages', () => {
    platform.mockReturnValue('web')
    mount()
    input.focus()
    vi.advanceTimersByTime(180)
    expect(scroll).not.toHaveBeenCalled()
    app?.unmount()
    platform.mockReturnValue('android')
    mount()
    content.classList.add('ion-page-hidden')
    window.dispatchEvent(new Event('resize'))
    vi.advanceTimersByTime(180)
    expect(scroll).not.toHaveBeenCalled()
  })
  it('cancels pending scroll on teardown', () => {
    mount()
    input.focus()
    app?.unmount()
    app = undefined
    vi.advanceTimersByTime(180)
    expect(scroll).not.toHaveBeenCalled()
  })
})
