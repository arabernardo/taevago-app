import { Capacitor } from '@capacitor/core'
import { computed, onMounted, onScopeDispose, ref, shallowRef } from 'vue'
import { registerWebServiceWorker } from '@/services/pwa'

export const UPDATE_TIMEOUT_MS = 20_000
export const UPDATE_CHECK_INTERVAL_MS = 30 * 60_000
const CHECK_COOLDOWN_MS = 60_000

interface UpdateOptions {
  canUpdate: () => boolean
  reload: () => void
}

/** Use the native worker lifecycle so registration and activation remain
 * explicit. Only an accepted update may request SKIP_WAITING and reload.
 * A controller change from another tab is never consent to reload this tab.
 */
export function createPWAUpdateController({ canUpdate, reload }: UpdateOptions) {
  const waiting = shallowRef<ServiceWorker | null>(null)
  const postponed = shallowRef<ServiceWorker | null>(null)
  const reloadRequired = ref(false)
  const reloadPostponed = ref(false)
  const applying = ref(false)
  const error = ref('')
  const showPrompt = computed(() => canUpdate() && (
    applying.value ||
    (reloadRequired.value && !reloadPostponed.value) ||
    (!!waiting.value && waiting.value !== postponed.value)
  ))

  let registration: ServiceWorkerRegistration | null = null
  let container: ServiceWorkerContainer | null = null
  let previousController: ServiceWorker | null = null
  let installing: ServiceWorker | null = null
  let observedWaiting: ServiceWorker | null = null
  let requested: ServiceWorker | null = null
  let timer: ReturnType<typeof setTimeout> | undefined
  let interval: ReturnType<typeof setInterval> | undefined
  let lastCheck = -Infinity
  let checking = false
  let disposed = false
  let reloading = false

  function stopApplying() {
    clearTimeout(timer)
    timer = undefined
    requested?.removeEventListener('statechange', onRequestedState)
    requested = null
    applying.value = false
  }

  function syncWaiting() {
    const candidate = registration?.waiting ?? null
    // An initial install, with no previous active worker, is not an update.
    const next = candidate && candidate.state === 'installed' &&
      (registration?.active || container?.controller) ? candidate : null
    if (next !== observedWaiting) {
      observedWaiting?.removeEventListener('statechange', onWaitingState)
      observedWaiting = next
      observedWaiting?.addEventListener('statechange', onWaitingState)
    }
    if (waiting.value !== next) {
      waiting.value = next
      // Later suppresses just this worker; a newer waiting worker is new news.
      if (next && next !== postponed.value) error.value = ''
    }
  }

  function onWaitingState() {
    syncWaiting()
  }

  // Keep a separate listener on the accepted worker, even after it leaves
  // registration.waiting (e.g. while activating or becoming redundant).
  function onRequestedState() {
    if (requested?.state === 'redundant') {
      stopApplying()
      syncWaiting()
      error.value = 'The update was replaced or could not activate. Try again when available.'
    }
  }

  function onInstallingState() {
    syncWaiting()
    if (installing?.state === 'redundant' || installing?.state === 'activated') observeInstalling()
  }

  function observeInstalling() {
    installing?.removeEventListener('statechange', onInstallingState)
    installing = registration?.installing ?? null
    installing?.addEventListener('statechange', onInstallingState)
    syncWaiting()
  }

  function reloadOnce() {
    if (reloading || !canUpdate()) return
    reloading = true
    reload()
  }

  function onControllerChange() {
    const next = container?.controller ?? null
    if (!next || next === previousController) return
    const wasControlled = previousController !== null
    previousController = next

    const acceptedThisWorker = requested === next
    // An unrelated controller change cannot satisfy an activation request.
    if (requested) stopApplying()
    syncWaiting()
    if (!acceptedThisWorker && !wasControlled) return // first installation

    // Update is active; a reload is still a separate, guarded action.
    reloadRequired.value = true
    reloadPostponed.value = false
    error.value = ''
    if (acceptedThisWorker && canUpdate()) reloadOnce()
  }

  function later() {
    if (applying.value) return
    postponed.value = waiting.value
    reloadPostponed.value = reloadRequired.value
    error.value = ''
  }

  function updateNow() {
    if (disposed || reloading || applying.value || !canUpdate()) return
    syncWaiting()
    if (reloadRequired.value) {
      reloadOnce()
      return
    }
    const candidate = waiting.value
    if (!candidate) return
    postponed.value = null
    error.value = ''
    requested = candidate
    candidate.addEventListener('statechange', onRequestedState)
    applying.value = true
    // Never reload just because the timeout elapsed. A late activation is
    // treated like any external controller change and needs explicit consent.
    timer = setTimeout(() => {
      stopApplying()
      syncWaiting()
      error.value = 'The update is taking longer than expected. Try again later.'
    }, UPDATE_TIMEOUT_MS)
    try {
      candidate.postMessage({ type: 'SKIP_WAITING' })
    } catch {
      stopApplying()
      error.value = 'Could not start the update. Try again later.'
    }
  }

  async function checkForUpdate() {
    if (disposed || !registration || checking || navigator.onLine === false ||
        document.visibilityState === 'hidden' || Date.now() - lastCheck < CHECK_COOLDOWN_MS) return
    checking = true
    lastCheck = Date.now()
    try {
      await registration.update()
    } catch {
      // An offline deployment or failed check must never block normal use.
    } finally {
      checking = false
      if (!disposed) observeInstalling()
    }
  }

  function checkOnResume() {
    if (document.visibilityState === 'visible') void checkForUpdate()
  }

  function attach(reg: ServiceWorkerRegistration, worker: ServiceWorkerContainer) {
    if (disposed || registration) return
    registration = reg
    container = worker
    previousController = worker.controller
    reg.addEventListener('updatefound', observeInstalling)
    worker.addEventListener('controllerchange', onControllerChange)
    observeInstalling() // catches an install or waiting update before listener setup
    document.addEventListener('visibilitychange', checkOnResume)
    window.addEventListener('online', checkOnResume)
    window.addEventListener('pageshow', checkOnResume)
    interval = setInterval(checkOnResume, UPDATE_CHECK_INTERVAL_MS)
    // Registration already triggers a browser update check on launch.
    lastCheck = Date.now()
  }

  function dispose() {
    if (disposed) return
    disposed = true
    stopApplying()
    clearInterval(interval)
    registration?.removeEventListener('updatefound', observeInstalling)
    container?.removeEventListener('controllerchange', onControllerChange)
    installing?.removeEventListener('statechange', onInstallingState)
    observedWaiting?.removeEventListener('statechange', onWaitingState)
    document.removeEventListener('visibilitychange', checkOnResume)
    window.removeEventListener('online', checkOnResume)
    window.removeEventListener('pageshow', checkOnResume)
    waiting.value = null
    reloadRequired.value = false
  }

  return { showPrompt, applying, reloadRequired, error, later, updateNow, attach, dispose, checkForUpdate }
}

/** Called exactly once by the app shell, not by individual cached Ionic pages. */
export function usePWA(canUpdate: () => boolean) {
  const controller = createPWAUpdateController({
    canUpdate,
    reload: () => window.location.reload(),
  })
  let disposed = false
  onMounted(async () => {
    const registration = await registerWebServiceWorker({
      dev: import.meta.env.DEV,
      native: Capacitor.isNativePlatform(),
    })
    if (!disposed && registration) controller.attach(registration, navigator.serviceWorker)
  })
  onScopeDispose(() => {
    disposed = true
    controller.dispose()
  })
  return controller
}
