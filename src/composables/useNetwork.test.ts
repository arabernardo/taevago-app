import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createApp, nextTick, type App } from 'vue'
import OfflineBanner from '@/components/OfflineBanner.vue'
import { useNetwork } from './useNetwork'

let online = true
let root: HTMLElement
let app: App | undefined

beforeEach(() => {
  online = true
  vi.spyOn(navigator, 'onLine', 'get').mockImplementation(() => online)
  root = document.createElement('div')
  document.body.append(root)
})
afterEach(() => {
  app?.unmount()
  app = undefined
  root.remove()
  vi.restoreAllMocks()
})

describe('offline network notice', () => {
  it('shows a local-only warning on an offline cold start and hides it when reconnected', async () => {
    online = false
    app = createApp(OfflineBanner)
    app.mount(root)
    expect(root.textContent).toContain('Offline.')
    expect(root.textContent).toContain('Local sample data only')
    expect(root.textContent).toContain('Demo changes stay on this device')
    online = true
    window.dispatchEvent(new Event('online'))
    await nextTick()
    expect(root.querySelector('.offline-banner')).toBeNull()
  })

  it('updates on disconnection, pageshow and visible resume', async () => {
    app = createApp(OfflineBanner)
    app.mount(root)
    expect(root.querySelector('.offline-banner')).toBeNull()
    online = false
    window.dispatchEvent(new Event('offline'))
    await nextTick()
    expect(root.querySelector('.offline-banner')).not.toBeNull()
    online = true
    window.dispatchEvent(new Event('pageshow'))
    await nextTick()
    expect(root.querySelector('.offline-banner')).toBeNull()
    online = false
    vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('visible')
    document.dispatchEvent(new Event('visibilitychange'))
    await nextTick()
    expect(root.querySelector('.offline-banner')).not.toBeNull()
  })

  it('removes its event listeners on unmount', () => {
    let network!: ReturnType<typeof useNetwork>
    app = createApp({ setup() { network = useNetwork(); return () => null } })
    app.mount(root)
    expect(network.offline.value).toBe(false)
    app.unmount()
    app = undefined
    online = false
    window.dispatchEvent(new Event('offline'))
    window.dispatchEvent(new Event('pageshow'))
    document.dispatchEvent(new Event('visibilitychange'))
    expect(network.offline.value).toBe(false)
  })
})
