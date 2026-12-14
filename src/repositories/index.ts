import { MockPlaceRepository } from './mock/MockPlaceRepository'
import { MockProfileRepository, MockReportRepository } from './mock/MockOthers'
import { MockReviewRepository } from './mock/MockReviewRepository'
import type { PlaceRepository, ProfileRepository, ReportRepository, ReviewRepository } from './types'

/**
 * The single place that decides where data comes from.
 * When the backend exists: add repositories/supabase/*, then branch on VITE_DATA_SOURCE here.
 * Pages, stores and components never import a concrete repository.
 */
const source = import.meta.env.VITE_DATA_SOURCE ?? 'mock'
if (source !== 'mock') throw new Error(`Data source "${source}" is not implemented yet. Use VITE_DATA_SOURCE=mock.`)

export const placeRepo: PlaceRepository = new MockPlaceRepository()
export const reviewRepo: ReviewRepository = new MockReviewRepository()
export const reportRepo: ReportRepository = new MockReportRepository()
export const profileRepo: ProfileRepository = new MockProfileRepository()
