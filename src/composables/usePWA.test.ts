import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ref, type Ref } from 'vue'
import { createPWAUpdateController, UPDATE_CHECK_INTERVAL_MS, UPDATE_TIMEOUT_MS } from './usePWA'

class Worker extends EventTarget {
  state: ServiceWorkerState
  postMessage = vi.fn()
  constructor(state: ServiceWorkerState = 'installed') { super(); this.state = state }
  change(state: ServiceWorkerState) {
    this.state = state
    this.dispatchEvent(new Event('statechange'))
  }
}
class Registration extends EventTarget {
  active: Worker | null = new Worker('activated')
  waiting: Worker | null = null
  installing: Worker | null = null
  update = vi.fn(async () => this)
}
class Container extends EventTarget {
  controller: Worker | null = null
  control(worker: Worker) {
    this.controller = worker
    this.dispatchEvent(new Event('controllerchange'))
  }
}
let reg: Registration
let container: Container
let safe: Ref<boolean>
let reload: ReturnType<typeof vi.fn>
let pwa: ReturnType<typeof createPWAUpdateController>

function attach() {
  pwa.attach(reg as unknown as ServiceWorkerRegistration, container as unknown as ServiceWorkerContainer)
}
function install(worker = new Worker('installing')) {
  reg.installing = worker
  reg.dispatchEvent(new Event('updatefound'))
  reg.installing = null
  reg.waiting = worker
  worker.change('installed')
  return worker
}
function activate(worker: Worker) {
  reg.waiting = null
  reg.active = worker
  worker.change('activated')
  container.control(worker)
}
beforeEach(() => {
  vi.useFakeTimers()
  vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('visible')
  vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(true)
  reg = new Registration()
  container = new Container()
  container.controller = reg.active
  safe = ref(true)
  reload = vi.fn()
  pwa = createPWAUpdateController({ canUpdate: () => safe.value, reload })
})
afterEach(() => {
  pwa.dispose()
  vi.restoreAllMocks()
  vi.useRealTimers()
})

describe('explicit PWA updates', () => {
  it('does not prompt or reload on first installation', () => {
    reg.active = null
    container.controller = null
    attach()
    const initial = install()
    expect(pwa.showPrompt.value).toBe(false)
    activate(initial)
    expect(pwa.showPrompt.value).toBe(false)
    expect(initial.postMessage).not.toHaveBeenCalled()
    expect(reload).not.toHaveBeenCalled()
  })

  it('catches an already waiting worker on startup and a newly installed update', () => {
    reg.waiting = new Worker()
    attach()
    expect(pwa.showPrompt.value).toBe(true)
    pwa.later()
    expect(pwa.showPrompt.value).toBe(false)
    const next = install()
    expect(pwa.showPrompt.value).toBe(true)
    expect(next.postMessage).not.toHaveBeenCalled()
    expect(reload).not.toHaveBeenCalled()
  })

  it('Later leaves the same worker waiting without a refresh', () => {
    attach()
    const worker = install()
    pwa.later()
    expect(pwa.showPrompt.value).toBe(false)
    worker.change('installed')
    expect(pwa.showPrompt.value).toBe(false)
    expect(worker.postMessage).not.toHaveBeenCalled()
    expect(reload).not.toHaveBeenCalled()
  })

  it('activates only on acceptance and reloads once when that worker controls the page', () => {
    attach()
    const worker = install()
    pwa.updateNow()
    pwa.updateNow()
    expect(worker.postMessage).toHaveBeenCalledOnce()
    expect(worker.postMessage).toHaveBeenCalledWith({ type: 'SKIP_WAITING' })
    expect(pwa.applying.value).toBe(true)
    expect(reload).not.toHaveBeenCalled()
    activate(worker)
    expect(reload).toHaveBeenCalledOnce()
    container.control(worker)
    pwa.updateNow()
    expect(reload).toHaveBeenCalledOnce()
  })

  it('hides the prompt and rejects update requests during protected work', () => {
    attach()
    const worker = install()
    safe.value = false
    expect(pwa.showPrompt.value).toBe(false)
    pwa.updateNow()
    expect(worker.postMessage).not.toHaveBeenCalled()
    safe.value = true
    expect(pwa.showPrompt.value).toBe(true)
    expect(reload).not.toHaveBeenCalled()
  })

  it('rechecks for new work that starts after Update now; never reloads automatically later', () => {
    attach()
    const worker = install()
    pwa.updateNow()
    safe.value = false
    activate(worker)
    expect(reload).not.toHaveBeenCalled()
    expect(pwa.reloadRequired.value).toBe(true)
    expect(pwa.showPrompt.value).toBe(false)
    safe.value = true
    expect(pwa.showPrompt.value).toBe(true)
    expect(reload).not.toHaveBeenCalled()
    pwa.updateNow()
    expect(reload).toHaveBeenCalledOnce()
  })

  it('does not reload when a different tab changes the controlling worker', () => {
    attach()
    const worker = install()
    activate(worker)
    expect(reload).not.toHaveBeenCalled()
    expect(pwa.reloadRequired.value).toBe(true)
    expect(pwa.showPrompt.value).toBe(true)
    pwa.later()
    expect(pwa.showPrompt.value).toBe(false)
    expect(reload).not.toHaveBeenCalled()
  })

  it('requires fresh consent if an unrelated worker takes control while applying', () => {
    attach()
    install()
    pwa.updateNow()
    activate(new Worker())
    expect(reload).not.toHaveBeenCalled()
    expect(pwa.applying.value).toBe(false)
    expect(pwa.reloadRequired.value).toBe(true)
    pwa.updateNow()
    expect(reload).toHaveBeenCalledOnce()
  })

  it('handles a thrown activation message without reloading and allows retry', () => {
    attach()
    const worker = install()
    worker.postMessage.mockImplementationOnce(() => { throw new Error('blocked') })
    pwa.updateNow()
    expect(pwa.applying.value).toBe(false)
    expect(pwa.error.value).toContain('Could not start')
    expect(reload).not.toHaveBeenCalled()
    pwa.updateNow()
    expect(pwa.applying.value).toBe(true)
  })

  it('times out without reloading; a late activation needs renewed consent', () => {
    attach()
    const worker = install()
    pwa.updateNow()
    vi.advanceTimersByTime(UPDATE_TIMEOUT_MS)
    expect(pwa.applying.value).toBe(false)
    expect(pwa.error.value).toContain('longer than expected')
    expect(reload).not.toHaveBeenCalled()
    activate(worker)
    expect(reload).not.toHaveBeenCalled()
    expect(pwa.reloadRequired.value).toBe(true)
    pwa.updateNow()
    expect(reload).toHaveBeenCalledOnce()
  })

  it('removes a failed waiting worker without a forced reload', () => {
    attach()
    const worker = install()
    pwa.updateNow()
    reg.waiting = null
    worker.change('redundant')
    expect(pwa.applying.value).toBe(false)
    expect(pwa.showPrompt.value).toBe(false)
    expect(reload).not.toHaveBeenCalled()
  })

  it('checks on visible resume and at the interval; throttles repeated events and ignores offline checks', async () => {
    attach()
    vi.advanceTimersByTime(60_000)
    const online = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
    await pwa.checkForUpdate()
    expect(reg.update).not.toHaveBeenCalled()
    online.mockReturnValue(true)
    reg.update.mockRejectedValueOnce(new Error('network error'))
    await pwa.checkForUpdate()
    expect(reg.update).toHaveBeenCalledOnce()
    await pwa.checkForUpdate()
    expect(reg.update).toHaveBeenCalledOnce()
    await vi.advanceTimersByTimeAsync(UPDATE_CHECK_INTERVAL_MS)
    expect(reg.update).toHaveBeenCalledTimes(2)
    expect(reload).not.toHaveBeenCalled()
  })

  it('cleans listeners and timers on disposal; ignores late events', async () => {
    attach()
    const worker = install()
    pwa.updateNow()
    pwa.dispose()
    activate(worker)
    reg.dispatchEvent(new Event('updatefound'))
    await vi.advanceTimersByTimeAsync(UPDATE_CHECK_INTERVAL_MS + UPDATE_TIMEOUT_MS)
    expect(reload).not.toHaveBeenCalled()
    expect(reg.update).not.toHaveBeenCalled()
    expect(pwa.showPrompt.value).toBe(false)
  })
})
