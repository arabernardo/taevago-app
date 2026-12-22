import { appEnvironment } from '@/config/environment'
import { trustLevelFor } from '@/services/scoring'
import type { Place, Profile, Report, Review } from '@/types'
import { ME, clone } from './config'
import { seedPlaces, seedReviews } from './seed'

const KEY = appEnvironment.mode === 'development' ? 'taevago.mock.v1' : 'taevago.demo.v1'
interface Db { places: Place[]; reviews: Review[]; reports: Report[]; me: Profile }

// Undefined is reserved for isolated legacy unit tests; runtime repositories
// always capture the authenticated owner at the beginning of each operation.
export function accountDbKey(owner?: string): string {
  return owner === undefined ? KEY : KEY + '.account.' + encodeURIComponent(owner)
}
const seed = (owner?: string): Db => ({
  places: clone(seedPlaces()), reviews: clone(seedReviews()), reports: [],
  me: { id: owner ?? ME.id, displayName: owner ? 'Tae Hero' : 'Taevago User',
    points: owner ? 0 : 20,
    contributions: { places: 0, reviews: owner ? 0 : 2, confirmations: 0 }, trustLevel: 'newcomer' },
})
const databases = new Map<string, Db>()
export function getDb(owner?: string): Db {
  const key = accountDbKey(owner)
  let db = databases.get(key)
  if (!db) {
    try {
      const raw = localStorage.getItem(key)
      const parsed = raw ? JSON.parse(raw) as Db : null
      if (parsed?.me.id === (owner ?? ME.id)) db = parsed
    } catch { /* invalid or unavailable storage */ }
    db ??= seed(owner)
    databases.set(key, db)
  }
  return db
}
export function saveDb(owner?: string): void {
  const key = accountDbKey(owner)
  const db = databases.get(key)
  if (!db) return
  const { contributions: c } = db.me
  db.me.trustLevel = trustLevelFor(c.places + c.reviews + c.confirmations)
  try { localStorage.setItem(key, JSON.stringify(clone(db))) } catch { /* memory only */ }
}
export function resetDb(owner?: string): void {
  databases.set(accountDbKey(owner), seed(owner))
  saveDb(owner)
}
export function clearMockMemory(): void { databases.clear() }

/** Delete only this account's demo records on this origin, in both modes. */
export function removeAccountDemoData(owner: string): boolean {
  if (!owner) return false
  const suffix = '.account.' + encodeURIComponent(owner)
  let removed = true
  for (const prefix of ['taevago.mock.v1', 'taevago.demo.v1']) {
    const key = prefix + suffix
    databases.delete(key)
    try { localStorage.removeItem(key) } catch { removed = false }
  }
  return removed
}
