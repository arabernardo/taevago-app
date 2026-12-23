import type { DefaultOptions } from '@tanstack/vue-query'

/** Shared reads need internet. Writes must attempt immediately (and fail
 * offline in the RPC adapter) rather than pause and resume under a new user. */
export function queryDefaultsFor(dataSource: string): DefaultOptions {
  const networkMode = dataSource === 'mock' ? 'always' : 'online'
  return { queries: { networkMode }, mutations: { networkMode: 'always', retry: false } }
}
