import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { registerWebServiceWorker } from './pwa'

const registration = {} as ServiceWorkerRegistration
const register = vi.fn()

beforeEach(() => {
  register.mockReset().mockResolvedValue(registration)
  vi.stubGlobal('isSecureContext', true)
  vi.stubGlobal('navigator', { serviceWorker: { register } })
})
afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('production web-only PWA registration', () => {
  it('registers the local worker exactly once for a secure production web launch', async () => {
    expect(await registerWebServiceWorker({ dev: false, native: false })).toBe(registration)
    expect(register).toHaveBeenCalledOnce()
    expect(register).toHaveBeenCalledWith('/sw.js', { scope: '/', updateViaCache: 'none' })
  })

  it.each([
    { dev: true, native: false },
    { dev: false, native: true },
    { dev: true, native: true },
  ])('skips registration for %j', async options => {
    expect(await registerWebServiceWorker(options)).toBeNull()
    expect(register).not.toHaveBeenCalled()
  })

  it('skips insecure origins', async () => {
    vi.stubGlobal('isSecureContext', false)
    expect(await registerWebServiceWorker({ dev: false, native: false })).toBeNull()
    expect(register).not.toHaveBeenCalled()
  })

  it('skips browsers without service-worker support', async () => {
    vi.stubGlobal('navigator', {})
    expect(await registerWebServiceWorker({ dev: false, native: false })).toBeNull()
    expect(register).not.toHaveBeenCalled()
  })

  it('handles a blocked or failed registration without breaking the app', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    register.mockRejectedValue(new Error('blocked'))
    expect(await registerWebServiceWorker({ dev: false, native: false })).toBeNull()
    expect(warn).toHaveBeenCalledOnce()
  })
})
