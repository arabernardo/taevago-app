import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createApp, type App as VueApp } from 'vue'
import { useNativeApp } from './useNativeApp'

const { platform, addListener, getState, remove } = vi.hoisted(() => ({
  platform: vi.fn(() => 'android'),
  addListener: vi.fn(),
  getState: vi.fn(),
  remove: vi.fn(async () => {}),
}))
vi.mock('@capacitor/core', () => ({ Capacitor: { getPlatform: platform } }))
vi.mock('@capacitor/app', () => ({ App: { addListener, getState } }))

function deferred<T>() {
  let resolve!: (value: T) => void
  let reject!: (reason: Error) => void
  const promise = new Promise<T>((yes, no) => { resolve = yes; reject = no })
  return { promise, resolve, reject }
}

let app: VueApp | undefined
let root: HTMLElement
let nativeEvent: (state: { isActive: boolean }) => void
let visible: DocumentVisibilityState
const reconcileSession = vi.fn<() => Promise<void>>()
const refreshLocation = vi.fn<() => Promise<void>>()
const canUseLocation = vi.fn<() => boolean>()

function mount() {
  let lifecycle!: ReturnType<typeof useNativeApp>
  app = createApp({
    setup() {
      lifecycle = useNativeApp({ reconcileSession, canUseLocation, refreshLocation })
      return () => null
    },
  })
  app.mount(root)
  return lifecycle
}
function native(active: boolean) { nativeEvent({ isActive: active }) }
function visibility(state: DocumentVisibilityState) {
  visible = state
  document.dispatchEvent(new Event('visibilitychange'))
}
function pageshow(persisted: boolean) {
  window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted }))
}
async function flush() {
  for (let i = 0; i < 12; i++) await Promise.resolve()
}

beforeEach(() => {
  vi.resetAllMocks()
  visible = 'visible'
  vi.spyOn(document, 'visibilityState', 'get').mockImplementation(() => visible)
  platform.mockReturnValue('android')
  addListener.mockImplementation(async (_event, callback) => {
    nativeEvent = callback
    return { remove }
  })
  getState.mockResolvedValue({ isActive: true })
  remove.mockResolvedValue(undefined)
  reconcileSession.mockResolvedValue(undefined)
  refreshLocation.mockResolvedValue(undefined)
  canUseLocation.mockReturnValue(true)
  root = document.createElement('div')
  document.body.append(root)
})
afterEach(() => {
  app?.unmount()
  app = undefined
  root.remove()
  vi.restoreAllMocks()
})

describe('native foreground lifecycle', () => {
  it('registers one Android listener without an extra cold-start refresh', async () => {
    const lifecycle = mount()
    await flush()
    expect(addListener).toHaveBeenCalledOnce()
    expect(addListener).toHaveBeenCalledWith('appStateChange', expect.any(Function))
    expect(getState).toHaveBeenCalledOnce()
    expect(lifecycle.isForeground()).toBe(true)
    expect(reconcileSession).not.toHaveBeenCalled()
    expect(refreshLocation).not.toHaveBeenCalled()
  })
  it('refreshes session first, then location on foreground return', async () => {
    const auth = deferred<void>()
    reconcileSession.mockReturnValueOnce(auth.promise)
    const lifecycle = mount()
    await flush()
    native(false)
    expect(lifecycle.isForeground()).toBe(false)
    native(true)
    await flush()
    expect(lifecycle.isForeground()).toBe(true)
    expect(reconcileSession).toHaveBeenCalledOnce()
    expect(refreshLocation).not.toHaveBeenCalled()
    auth.resolve()
    await flush()
    expect(refreshLocation).toHaveBeenCalledOnce()
  })
  it('ignores duplicate native events and browser events once native state is known', async () => {
    mount()
    await flush()
    native(false)
    visibility('hidden')
    visibility('visible')
    pageshow(true)
    expect(reconcileSession).not.toHaveBeenCalled()
    native(true)
    native(true)
    visibility('visible')
    pageshow(true)
    await flush()
    native(true)
    await flush()
    expect(reconcileSession).toHaveBeenCalledOnce()
    expect(refreshLocation).toHaveBeenCalledOnce()
  })
  it('rechecks access after awaiting auth and skips GPS when access is lost', async () => {
    const auth = deferred<void>()
    reconcileSession.mockReturnValueOnce(auth.promise)
    mount()
    await flush()
    native(false)
    native(true)
    await flush()
    canUseLocation.mockReturnValue(false)
    auth.resolve()
    await flush()
    expect(reconcileSession).toHaveBeenCalledOnce()
    expect(refreshLocation).not.toHaveBeenCalled()
  })
  it('does not start GPS after returning to the background during auth', async () => {
    const auth = deferred<void>()
    reconcileSession.mockReturnValueOnce(auth.promise)
    mount()
    await flush()
    native(false)
    native(true)
    await flush()
    native(false)
    auth.resolve()
    await flush()
    expect(refreshLocation).not.toHaveBeenCalled()
  })
  it('only lets the latest foreground cycle start GPS after rapid switches', async () => {
    const auth = deferred<void>()
    reconcileSession.mockReturnValue(auth.promise)
    mount()
    await flush()
    native(false)
    native(true)
    await flush()
    native(false)
    native(true)
    await flush()
    auth.resolve()
    await flush()
    expect(reconcileSession).toHaveBeenCalledTimes(2)
    expect(refreshLocation).toHaveBeenCalledOnce()
  })
  it('does not overwrite a newer native event with a delayed initial state', async () => {
    const initial = deferred<{ isActive: boolean }>()
    getState.mockReturnValue(initial.promise)
    const lifecycle = mount()
    await flush()
    native(false)
    initial.resolve({ isActive: true })
    await flush()
    expect(lifecycle.isForeground()).toBe(false)
    expect(reconcileSession).not.toHaveBeenCalled()
    native(true)
    await flush()
    expect(refreshLocation).toHaveBeenCalledOnce()
  })
  it('uses browser visibility if native listener registration fails', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    addListener.mockRejectedValue(new Error('unavailable'))
    mount()
    await flush()
    visibility('hidden')
    visibility('visible')
    await flush()
    expect(refreshLocation).toHaveBeenCalledOnce()
  })
  it('still uses native events if the initial state read fails', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    getState.mockRejectedValue(new Error('unavailable'))
    mount()
    await flush()
    native(false)
    native(true)
    await flush()
    expect(refreshLocation).toHaveBeenCalledOnce()
  })
  it('allows the next foreground cycle to retry after a refresh failure', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    reconcileSession.mockRejectedValueOnce(new Error('unavailable'))
    mount()
    await flush()
    native(false)
    native(true)
    await flush()
    expect(refreshLocation).not.toHaveBeenCalled()
    native(false)
    native(true)
    await flush()
    expect(refreshLocation).toHaveBeenCalledOnce()
  })
  it('removes only its own native listener and prevents late GPS work on teardown', async () => {
    const auth = deferred<void>()
    reconcileSession.mockReturnValueOnce(auth.promise)
    const lifecycle = mount()
    await flush()
    native(false)
    native(true)
    await flush()
    app?.unmount()
    app = undefined
    auth.resolve()
    native(true)
    visibility('visible')
    await flush()
    expect(remove).toHaveBeenCalledOnce()
    expect(lifecycle.isForeground()).toBe(false)
    expect(refreshLocation).not.toHaveBeenCalled()
  })
  it('removes a listener even if registration finishes after teardown', async () => {
    const registration = deferred<{ remove: typeof remove }>()
    addListener.mockReturnValue(registration.promise)
    mount()
    app?.unmount()
    app = undefined
    registration.resolve({ remove })
    await flush()
    expect(remove).toHaveBeenCalledOnce()
    expect(getState).not.toHaveBeenCalled()
  })
})

describe('browser and PWA lifecycle fallback', () => {
  it.each(['web', 'ios'])('preserves visibility and persisted pageshow refreshes on %s', async (value) => {
    platform.mockReturnValue(value)
    mount()
    await flush()
    expect(addListener).not.toHaveBeenCalled()
    visibility('hidden')
    visibility('visible')
    pageshow(true)
    await flush()
    expect(refreshLocation).toHaveBeenCalledOnce()
    pageshow(false)
    await flush()
    expect(refreshLocation).toHaveBeenCalledOnce()
    pageshow(true)
    await flush()
    expect(refreshLocation).toHaveBeenCalledTimes(2)
  })
  it('does not run on a hidden browser page or after teardown', async () => {
    platform.mockReturnValue('web')
    visible = 'hidden'
    const lifecycle = mount()
    pageshow(true)
    await flush()
    expect(lifecycle.isForeground()).toBe(false)
    expect(reconcileSession).not.toHaveBeenCalled()
    app?.unmount()
    app = undefined
    visibility('visible')
    pageshow(true)
    await flush()
    expect(reconcileSession).not.toHaveBeenCalled()
  })
})
