/** Knobs for the mock layer. The Profile page "Dev tools" section changes these. */
export const mockConfig = {
  delayMs: 350,
  bypassProximity: true,
}
export const delay = () => new Promise<void>((r) => setTimeout(r, mockConfig.delayMs))
export const ME = { id: 'u_me', name: 'You' }
export const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T
export const newId = (prefix: string) => `${prefix}_${Math.random().toString(36).slice(2, 9)}`
