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
  resetDb()
  return true
}

export const placeRepo: PlaceRepository = new MockPlaceRepository()
export const reviewRepo: ReviewRepository = new MockReviewRepository()
export const reportRepo: ReportRepository = new MockReportRepository()
export const profileRepo: ProfileRepository = new MockProfileRepository()
