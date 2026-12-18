import { appEnvironment } from '@/config/environment'
import { trustLevelFor } from '@/services/scoring'
import type { Place, Profile, Report, Review } from '@/types'
import { ME, clone } from './config'
import { seedPlaces, seedReviews } from './seed'

// Keep existing local development data; release/demo writes use a separate key.
const KEY = appEnvironment.mode === 'development' ? 'taevago.mock.v1' : 'taevago.demo.v1'

interface Db {
  places: Place[]
  reviews: Review[]
  reports: Report[]
  me: Profile
}

const freshMe = (): Profile => ({
  id: ME.id,
  displayName: 'Taevago User',
  points: 20,
  contributions: { places: 0, reviews: 2, confirmations: 0 },
  trustLevel: 'newcomer',
})

const seed = (): Db => ({ places: seedPlaces(), reviews: seedReviews(), reports: [], me: freshMe() })

let db: Db | null = null

function load(): Db | null {
  try {
    const raw = localStorage.getItem(KEY)
    return raw ? (JSON.parse(raw) as Db) : null
  } catch {
    return null
  }
}

export function getDb(): Db {
  if (!db) db = load() ?? seed()
  return db
}

export function saveDb(): void {
  if (!db) return
  const { contributions: c } = db.me
  db.me.trustLevel = trustLevelFor(c.places + c.reviews + c.confirmations)
  try {
    localStorage.setItem(KEY, JSON.stringify(clone(db)))
  } catch {
    /* storage full or unavailable: the mock still works in memory */
  }
}

export function resetDb(): void {
  db = seed()
  saveDb()
}
