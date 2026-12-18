import { resolveEnvironment } from './environmentPolicy'

/** Public build configuration only; never put secrets in VITE_ variables. */
export const appEnvironment = resolveEnvironment(
  import.meta.env.DEV,
  import.meta.env.VITE_APP_MODE,
  import.meta.env.VITE_DATA_SOURCE,
)
