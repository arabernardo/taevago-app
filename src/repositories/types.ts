import type {
  LatLng, ModeratedPlace, ModerationItem, ModerationPlaceStatus, NearbyQuery, NewPlaceInput, NewReportInput, NewReviewInput,
  PlaceDetailView, PlaceView, Profile, Report, ReportOutcome, Review,
} from '@/types'

/**
 * The UI only talks to these interfaces. Mock and shared Supabase adapters implement these contracts.
 * The selector prevents release builds from using the D1 preview backend.
 * Every location-sensitive write takes the user's location because the backend must verify proximity server-side.
 */
export interface PlaceRepository {
  getNearby(query: NearbyQuery): Promise<PlaceView[]>
  getById(id: string, origin: LatLng | null): Promise<PlaceDetailView>
  findPossibleDuplicates(location: LatLng, name: string): Promise<PlaceView[]>
  create(input: NewPlaceInput, userLocation: LatLng): Promise<PlaceView>
  /** "Yes, still here" one-tap confirmation */
  confirm(placeId: string, userLocation: LatLng): Promise<PlaceView>
}

export interface ReviewRepository {
  listByPlace(placeId: string): Promise<Review[]>
  create(input: NewReviewInput, userLocation: LatLng): Promise<Review>
}

export interface ReportRepository {
  create(input: NewReportInput): Promise<Report>
}

export interface ProfileRepository {
  getMe(): Promise<Profile>
}

/**
 * D5 moderation. The database checks the moderator allowlist on every call;
 * isModerator only decides whether the app shows the Moderation entry.
 */
export interface ModerationRepository {
  isModerator(): Promise<boolean>
  listOpenReports(): Promise<ModerationItem[]>
  listHiddenOrClosedPlaces(): Promise<ModeratedPlace[]>
  setPlaceStatus(placeId: string, status: ModerationPlaceStatus, note?: string): Promise<void>
  removeReview(reviewId: string, note?: string): Promise<void>
  closeReport(reportId: string, outcome: ReportOutcome, note?: string): Promise<void>
}
