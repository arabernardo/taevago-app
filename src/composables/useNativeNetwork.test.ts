import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createApp, type App } from 'vue'
import { isDeviceOnline, nativeConnected } from '@/services/connectivity'
import { useNativeNetwork } from './useNativeNetwork'

const { platform, add, get, remove, setOnline } = vi.hoisted(() => ({
  platform: vi.fn(() => 'android'), add: vi.fn(), get: vi.fn(), remove: vi.fn(async () => {}), setOnline: vi.fn(),
}))
vi.mock('@capacitor/core', () => ({ Capacitor: { getPlatform: platform } }))
vi.mock('@capacitor/network', () => ({ Network: { addListener: add, getStatus: get } }))
vi.mock('@tanstack/vue-query', () => ({ onlineManager: { setOnline } }))
let root: HTMLElement
let app: App | undefined
let event: (status: { connected: boolean }) => void
const reconnect = vi.fn()
beforeEach(() => {
  vi.clearAllMocks()
  nativeConnected.value = null
  platform.mockReturnValue('android')
  get.mockResolvedValue({ connected: true })
  add.mockImplementation(async (_, callback) => { event = callback; return { remove } })
  root = document.createElement('div')
  document.body.append(root)
})
afterEach(() => { app?.unmount(); app = undefined; root.remove(); nativeConnected.value = null })
function mount() {
  let network!: ReturnType<typeof useNativeNetwork>
  app = createApp({ setup() { network = useNativeNetwork(reconnect); return () => null } })
  app.mount(root)
  return network
}
describe('native network lifecycle', () => {
  it('uses native connection changes and reconciles only on a real reconnect', async () => {
    mount()
    await vi.waitFor(() => expect(nativeConnected.value).toBe(true))
    event({ connected: false })
    expect(isDeviceOnline()).toBe(false)
    expect(setOnline).toHaveBeenLastCalledWith(false)
    event({ connected: true })
    event({ connected: true })
    expect(reconnect).toHaveBeenCalledOnce()
    expect(setOnline).toHaveBeenLastCalledWith(true)
  })
  it('does not let delayed initial status override a newer native event', async () => {
    let resolve!: (value: { connected: boolean }) => void
    get.mockImplementationOnce(() => new Promise(yes => { resolve = yes }))
    mount()
    await vi.waitFor(() => expect(get).toHaveBeenCalled())
    event({ connected: false })
    resolve({ connected: true })
    await Promise.resolve(); await Promise.resolve()
    expect(nativeConnected.value).toBe(false)
  })
  it('refreshes status on app resume and removes only its own listener', async () => {
    const network = mount()
    await vi.waitFor(() => expect(nativeConnected.value).toBe(true))
    get.mockResolvedValue({ connected: false })
    await network.refresh()
    expect(nativeConnected.value).toBe(false)
    app?.unmount(); app = undefined
    expect(remove).toHaveBeenCalledOnce()
    expect(nativeConnected.value).toBeNull()
  })
  it('does not register a native listener for web', async () => {
    platform.mockReturnValue('web')
    mount()
    await Promise.resolve()
    expect(add).not.toHaveBeenCalled()
    expect(nativeConnected.value).toBeNull()
  })
})
