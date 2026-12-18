import { appEnvironment } from '@/config/environment'

let bypassProximity = appEnvironment.allowDevTools

/** Mock settings; even direct assignments cannot enable the bypass in a demo. */
export const mockConfig = {
  delayMs: 350,
  get bypassProximity() {
    return appEnvironment.allowDevTools && bypassProximity
  },
  set bypassProximity(value: boolean) {
    bypassProximity = appEnvironment.allowDevTools && value === true
  },
}
export const delay = () => new Promise<void>((r) => setTimeout(r, mockConfig.delayMs))
export const ME = { id: 'u_me', name: 'You' }
export const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T
export const newId = (prefix: string) => `${prefix}_${Math.random().toString(36).slice(2, 9)}`
