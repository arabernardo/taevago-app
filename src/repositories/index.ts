import { guardRepository, requireRepositoryAccess } from './access'
import { appEnvironment } from '@/config/environment'
import { resetDb } from './mock/db'
import { MockPlaceRepository } from './mock/MockPlaceRepository'
import { MockModerationRepository, MockProfileRepository, MockReportRepository } from './mock/MockOthers'
import { MockReviewRepository } from './mock/MockReviewRepository'
import { SupabasePlaceRepository } from './supabase/SupabasePlaceRepository'
import { SupabaseReviewRepository } from './supabase/SupabaseReviewRepository'
import { SupabaseProfileRepository } from './supabase/SupabaseProfileRepository'
import { SupabaseReportRepository } from './supabase/SupabaseReportRepository'
import { SupabaseModerationRepository } from './supabase/SupabaseModerationRepository'
import type { ModerationRepository, PlaceRepository, ProfileRepository, ReportRepository, ReviewRepository } from './types'

/**
 * The single place that decides where data comes from.
 * D1 adds a development-only shared backend; production remains explicitly gated.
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

export const placeRepo: PlaceRepository = guardRepository(dataSource === 'supabase' ? new SupabasePlaceRepository() : new MockPlaceRepository())
export const reviewRepo: ReviewRepository = guardRepository(dataSource === 'supabase' ? new SupabaseReviewRepository() : new MockReviewRepository())
export const reportRepo: ReportRepository = guardRepository(dataSource === 'supabase' ? new SupabaseReportRepository() : new MockReportRepository())
export const profileRepo: ProfileRepository = guardRepository(dataSource === 'supabase' ? new SupabaseProfileRepository() : new MockProfileRepository())
export const moderationRepo: ModerationRepository = guardRepository(dataSource === 'supabase' ? new SupabaseModerationRepository() : new MockModerationRepository())
