import type {
  LatLng, NearbyQuery, NewPlaceInput, NewReportInput, NewReviewInput, PlaceDetailView, PlaceView, Profile, Report, Review,
} from '@/types'

/**
 * The UI only talks to these interfaces. Today they are backed by in-memory mock data
 * (repositories/mock). Later add repositories/supabase with the same shapes and switch in repositories/index.ts.
 * Every write takes the user's location because the backend must verify proximity server-side.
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
