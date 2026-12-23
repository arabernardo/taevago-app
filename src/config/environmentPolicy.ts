export type AppEnvironment = Readonly<{
  mode: 'development' | 'demo'
  dataSource: 'mock' | 'supabase'
  allowDevTools: boolean
}>

/** Validate configuration before selecting a repository or requesting location. */
export function resolveEnvironment(
  dev: boolean,
  appMode?: string,
  dataSource?: string,
): AppEnvironment {
  const mode = appMode ?? (dev ? 'development' : 'production')
  const source = dataSource ?? 'mock'

  if (mode !== 'development' && mode !== 'demo' && mode !== 'production') {
    throw new Error('Invalid VITE_APP_MODE. Use development or demo; production is reserved for the real backend.')
  }
  if (mode === 'development' && !dev) {
    throw new Error('Development mode is not allowed in a release build. Set VITE_APP_MODE=demo.')
  }
  if (source !== 'mock' && source !== 'supabase') {
    throw new Error(`Data source "${source}" is not implemented yet. Use VITE_DATA_SOURCE=mock in development or demo.`)
  }
  // Shared data: local development, or a hosted test release labelled demo.
  // The database still limits writes to verified accounts on the tester list.
  if (source === 'supabase' && mode === 'development' && !dev) {
    throw new Error('Development mode is not allowed in a release build. Set VITE_APP_MODE=demo.')
  }
  if (source === 'supabase' && mode === 'demo' && dev) {
    throw new Error('Shared data is not enabled for the local demo. Use VITE_APP_MODE=development locally.')
  }
  if (mode === 'production') {
    throw new Error('Production requires the real backend (planned in Phase D). Use VITE_APP_MODE=demo for a sample-data release.')
  }

  return Object.freeze({ mode, dataSource: source, allowDevTools: dev && mode === 'development' && source === 'mock' })
}
