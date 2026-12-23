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
  if (source === 'supabase' && (!dev || mode !== 'development')) {
    throw new Error('Shared data is not enabled for release builds yet; D4–D5 and database acceptance must be completed.')
  }
  if (mode === 'production') {
    throw new Error('Production requires the real backend (planned in Phase D). Use VITE_APP_MODE=demo for a sample-data release.')
  }

  return Object.freeze({ mode, dataSource: source, allowDevTools: dev && mode === 'development' && source === 'mock' })
}
