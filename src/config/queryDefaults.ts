import type { DefaultOptions } from '@tanstack/vue-query'

/** Mock reads/writes use localStorage, so connectivity must not pause them.
 * A future server-backed repository keeps the normal online-only behavior.
 */
export function queryDefaultsFor(dataSource: string): DefaultOptions {
  const networkMode = dataSource === 'mock' ? 'always' : 'online'
  return { queries: { networkMode }, mutations: { networkMode } }
}
