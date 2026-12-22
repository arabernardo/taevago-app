/** Register only the production web/PWA worker. No worker, reload or
 * automatic update activation in Capacitor or the Vite development server.
 */
export async function registerWebServiceWorker({ dev, native }: {
  dev: boolean
  native: boolean
}): Promise<ServiceWorkerRegistration | null> {
  if (dev || native || !window.isSecureContext) return null

  try {
    const worker = navigator.serviceWorker
    if (!worker) return null
    const base = import.meta.env.BASE_URL
    return await worker.register(`${base}sw.js`, { scope: base, updateViaCache: 'none' })
  } catch (error) {
    // A blocked or failed worker must not prevent normal online app use.
    console.warn('Taevago offline setup is unavailable.', error)
    return null
  }
}
