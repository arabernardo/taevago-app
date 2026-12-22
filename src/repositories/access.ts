/** App-entry wiring supplies the authenticated identity. Unit tests may exercise
 * repositories in isolation without bootstrapping the application.
 * This is a client-side boundary, not a substitute for database RLS.
 */
let identity: (() => string | null) | undefined
export function installRepositoryAccess(resolveIdentity: () => string | null) {
  identity = resolveIdentity
}
export function requireRepositoryAccess(): string | undefined {
  if (!identity) return undefined // isolated repository unit tests, never the application entry
  const id = identity()
  if (!id) throw new Error('A verified account is required.')
  return id
}
export function guardRepository<T extends object>(repository: T): T {
  return new Proxy(repository, {
    get(target, key, receiver) {
      const value = Reflect.get(target, key, receiver)
      if (typeof value !== 'function') return value
      return async (...args: unknown[]) => {
        const owner = requireRepositoryAccess()
        const result = await Reflect.apply(value, target, args)
        if (requireRepositoryAccess() !== owner) throw new Error('Account changed during request.')
        return result
      }
    },
  })
}

/** Capture identity before an await and recheck immediately before touching data. */
export function assertRepositoryOwner(owner: string | undefined): void {
  if (requireRepositoryAccess() !== owner) throw new Error('Account changed during request.')
}
