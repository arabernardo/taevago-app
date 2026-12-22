import { guardRepository, requireRepositoryAccess } from './access'
import { appEnvironment } from '@/config/environment'
import { resetDb } from './mock/db'
import { MockPlaceRepository } from './mock/MockPlaceRepository'
import { MockProfileRepository, MockReportRepository } from './mock/MockOthers'
import { MockReviewRepository } from './mock/MockReviewRepository'
import type { PlaceRepository, ProfileRepository, ReportRepository, ReviewRepository } from './types'

/**
 * The single place that decides where data comes from.
 * When the backend exists: add repositories/supabase/*, then branch on VITE_DATA_SOURCE here.
 * Pages, stores and components never import a concrete repository.
 */
// The central configuration validates VITE_DATA_SOURCE before this selector runs.
export const dataSource = appEnvironment.dataSource

/** Reset is a developer action, not a normal repository capability. */
export function resetMockData(): boolean {
  if (!appEnvironment.allowDevTools || dataSource !== 'mock') return false
  const owner = requireRepositoryAccess()
  resetDb(owner)
  return true
}

export const placeRepo: PlaceRepository = guardRepository(new MockPlaceRepository())
export const reviewRepo: ReviewRepository = guardRepository(new MockReviewRepository())
export const reportRepo: ReportRepository = guardRepository(new MockReportRepository())
export const profileRepo: ProfileRepository = guardRepository(new MockProfileRepository())
