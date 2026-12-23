import { App } from '@capacitor/app'
import { Capacitor } from '@capacitor/core'
import { useBackButton, useIonRouter } from '@ionic/vue'
import { onScopeDispose } from 'vue'
import { useRoute } from 'vue-router'

type BackAction = 'stay' | 'minimize' | 'history' | { replace: string }

export function androidBackAction(path: string, coreAllowed: boolean, busy: boolean,
  recoveryPending: boolean, canGoBack: boolean): BackAction {
  path = path.toLowerCase().replace(/\/$/, '') || '/'
  if (busy) return 'stay'
  if (recoveryPending) return 'minimize'
  if (path === '/welcome') return 'minimize'
  if (path === '/login' || path === '/register') return { replace: '/welcome' }
  if (['/forgot-password', '/verify-email', '/reset-password', '/auth/callback', '/auth/google-callback'].includes(path)) {
    return { replace: '/login' }
  }
  if (!coreAllowed) return { replace: '/login' }
  if (path === '/tabs/explore') return 'minimize'
  if (path === '/tabs/add' || path === '/tabs/profile') return { replace: '/tabs/explore' }
  if (path === '/settings') return { replace: '/tabs/profile' }
  if ((path.startsWith('/place/') || path === '/emergency') && canGoBack) return 'history'
  return { replace: '/tabs/explore' }
}

// Ionic dispatches one event per native Back press, with overlays at 100 and
// default router history at 0. Only Ionic handlers perform navigation.
function register(priority: number, handler: (next: () => void) => void | Promise<void>) {
  const { unregister } = useBackButton(priority, handler)
  onScopeDispose(unregister)
}

export function useAndroidBack(auth: { coreAllowed: boolean; busy: boolean; recoveryPending: boolean }) {
  if (Capacitor.getPlatform?.() !== 'android') return
  const route = useRoute()
  const router = useIonRouter()
  // Capacitor App forwards the DOM backbutton event only while a native
  // backButton listener exists. This listener enables forwarding, not navigation.
  const listener = App.addListener('backButton', () => {})
  void listener.catch(() => console.warn('Android Back listener unavailable.'))
  onScopeDispose(() => { void listener.then(handle => handle.remove()).catch(() => {}) })
  register(10, async () => {
    const action = androidBackAction(route.path, auth.coreAllowed, auth.busy, auth.recoveryPending, router.canGoBack())
    if (action === 'stay') return
    if (action === 'minimize') await App.minimizeApp()
    else if (action === 'history') router.back()
    else router.replace(action.replace)
  })
}

/** A retained Ionic page only handles Back while its own route is active. */
export function useAndroidPageBack(path: string, handle: () => boolean) {
  if (Capacitor.getPlatform?.() !== 'android') return
  const route = useRoute()
  register(50, next => {
    if (route.path.replace(/\/$/, '') !== path || !handle()) next()
  })
}
