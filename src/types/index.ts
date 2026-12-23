export const PLACE_TYPES = ['mall', 'gas_station', 'restaurant', 'park', 'terminal', 'public', 'other'] as const
export type PlaceType = (typeof PLACE_TYPES)[number]

export const ACCESS_TYPES = ['free', 'paid', 'customers_only', 'needs_key'] as const
export type AccessType = (typeof ACCESS_TYPES)[number]

export const FEATURE_KEYS = ['bidet', 'tissue', 'soap', 'pwd', 'baby_changing', 'gender_neutral', 'no_queue'] as const
export type FeatureKey = (typeof FEATURE_KEYS)[number]

export const REPORT_REASONS = ['closed', 'wrong_location', 'dirty', 'no_longer_free', 'inappropriate_photo', 'other'] as const
export type ReportReason = (typeof REPORT_REASONS)[number]

export type PlaceStatus = 'pending' | 'live' | 'closed' | 'hidden'
export type PlaceSource = 'user' | 'osm_seed'
export type TrustLevel = 'newcomer' | 'regular' | 'tae_hero'

export interface LatLng {
  lat: number
  lng: number
}

/** A device location sample; timestamp uses Unix milliseconds, accuracy is in meters. */
export interface LocationFix {
  position: LatLng
  accuracyM: number
  timestamp: number
  isMock: boolean
  /** Explicit Android approximate-only permission, independent of reported accuracy. */
  isApproximate?: boolean
}

/** Philippine-local schedule. A missing day or null hours is unknown, not 24/7. */
export const WEEKDAYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'] as const
export type Weekday = (typeof WEEKDAYS)[number]
export interface DailyHours {
  opensAt: string
  closesAt: string
}
export type OpeningHours = DailyHours
  | { kind: 'always' }
  | { kind: 'weekly'; days: Partial<Record<Weekday, DailyHours | 'closed'>> }

export type Availability =
  | { state: 'scheduled_open' }
  | { state: 'closing_soon'; minutesUntilClose: number }
  | { state: 'scheduled_closed' | 'unknown' | 'reported_closed' | 'unavailable' }

/** "yes" of "total" reviewers said the place has this feature. */
export interface FeatureStat {
  yes: number
  total: number
}
export type FeatureStats = Partial<Record<FeatureKey, FeatureStat>>

export interface Place {
  id: string
  name: string
  type: PlaceType
  access: AccessType
  location: LatLng
  locationHint?: string
  pricePhp?: number
  hours: OpeningHours | null
  status: PlaceStatus
  source: PlaceSource
  features: FeatureStats
  ratingAvg: number
  ratingCount: number
  createdBy: string
  /** Shared payload exposes only the viewer ID (if confirmed), not other accounts. */
  confirmedBy: string[]
  /** Shared total; mock fixtures continue to use confirmedBy.length. */
  confirmationCount?: number
  lastConfirmedAt: string | null
  createdAt: string
}

/** What the UI actually renders: a Place plus values computed for the current user and time. */
export interface PlaceView extends Place {
  distanceM: number
  /** Bayesian-smoothed rating (see services/scoring.ts) */
  score: number
  /** Snapshot of reported availability; screens re-evaluate the schedule as time changes. */
  availability: Availability
  /** How many more confirmations a pending place needs before it goes live */
  confirmationsNeeded: number
}

/** Details can be read without GPS; distance is then unknown, not zero. */
export type PlaceDetailView = Omit<PlaceView, 'distanceM'> & { distanceM: number | null }

export interface Review {
  id: string
  placeId: string
  userId: string
  userName: string
  stars: number
  comment?: string
  featureVotes: Partial<Record<FeatureKey, boolean>>
  createdAt: string
}

export interface Report {
  id: string
  targetType: 'place' | 'review' | 'photo'
  targetId: string
  reason: ReportReason
  note?: string
  reporterId: string
  createdAt: string
}

/** Statuses a moderator may store. 'live' is derived from confirmations, never stored. */
export const MODERATION_PLACE_STATUSES = ['pending', 'closed', 'hidden'] as const
export type ModerationPlaceStatus = (typeof MODERATION_PLACE_STATUSES)[number]
export type ReportOutcome = 'resolved' | 'dismissed'

/** One open report in the moderation queue. Reporter identity is never included. */
export interface ModerationItem {
  id: string
  reason: ReportReason
  note?: string
  createdAt: string
  targetType: 'place' | 'review'
  place: { id: string; name: string; status: PlaceStatus; storedStatus: PlaceStatus; location: LatLng }
  review?: { id: string; stars: number; comment?: string; createdAt: string }
  openReportsOnTarget: number
}

/** A hidden or closed place a moderator can restore. */
export interface ModeratedPlace {
  id: string
  name: string
  storedStatus: 'hidden' | 'closed'
  location: LatLng
  changedAt: string
  note?: string
}

export interface Profile {
  id: string
  displayName: string
  points: number
  contributions: { places: number; reviews: number; confirmations: number }
  trustLevel: TrustLevel
}

export interface PlaceFilters {
  openNow: boolean
  freeOnly: boolean
  features: FeatureKey[]
  /** 0 = any */
  minScore: number
}
export type SortKey = 'distance' | 'rating'

export interface NearbyQuery {
  origin: LatLng
  radiusM: number
  filters: PlaceFilters
  sort: SortKey
}

export interface NewPlaceInput {
  name: string
  type: PlaceType
  access: AccessType
  pricePhp?: number
  locationHint?: string
  features: FeatureKey[]
  location: LatLng
  /** The user saw the duplicate suggestions and says this is a new place */
  notDuplicate?: boolean
}

export interface NewReviewInput {
  placeId: string
  stars: number
  comment?: string
  featureVotes: Partial<Record<FeatureKey, boolean>>
}

export interface NewReportInput {
  targetType: Report['targetType']
  targetId: string
  reason: ReportReason
  note?: string
}
