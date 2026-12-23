/** The user must be this close to a place to add, review or confirm it. The real backend must enforce this too. */
export const MAX_CONTRIBUTE_DISTANCE_M = 150
export const DUPLICATE_RADIUS_M = 50
export const MAX_NEW_PLACES_PER_DAY = 5
/** Shared database rolling 24-hour abuse limits (enforced by SQL). */
export const MAX_REVIEWS_PER_DAY = 20
export const MAX_CONFIRMATIONS_PER_DAY = 30
export const MAX_REPORTS_PER_DAY = 10
export const CONFIRMATIONS_TO_GO_LIVE = 2
export const REVIEW_COOLDOWN_DAYS = 30
export const MIN_RATINGS_TO_SHOW_SCORE = 3
export const POINTS = { place: 20, review: 10, confirmation: 3 } as const

/** Emergency suggestions use straight-line distance, not a walking-route estimate. */
export const EMERGENCY_RADIUS_M = 3000
export const EMERGENCY_RESULT_LIMIT = 5
export const CLOSING_SOON_MINUTES = 30
export const STALE_CONFIRMATION_DAYS = 30
