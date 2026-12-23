import { LocationError } from './location'
import { MAX_CONTRIBUTE_DISTANCE_M, MAX_NEW_PLACES_PER_DAY, MAX_REVIEWS_PER_DAY, MAX_CONFIRMATIONS_PER_DAY, MAX_REPORTS_PER_DAY, REVIEW_COOLDOWN_DAYS } from '@/constants/rules'

export type AppErrorCode =
  | 'TOO_FAR'
  | 'INVALID_LOCATION'
  | 'DUPLICATE_CHECK'
  | 'RATE_LIMIT'
  | 'DUPLICATE'
  | 'ALREADY_REVIEWED'
  | 'ALREADY_CONFIRMED'
  | 'OWN_PLACE'
  | 'NOT_FOUND'
  | 'SHARED_READ_ONLY'
  | 'ACCOUNT_CHANGED'
  | 'SHARED_TESTER_ONLY'
  | 'SHARED_OFFLINE'
  | 'INVALID_INPUT'
  | 'REVIEW_LIMIT'
  | 'CONFIRM_LIMIT'
  | 'REPORT_LIMIT'
  | 'ALREADY_REPORTED'
  | 'MODERATOR_ONLY'

export class AppError extends Error {
  code: AppErrorCode
  constructor(code: AppErrorCode, message?: string) {
    super(message ?? code)
    this.name = 'AppError'
    this.code = code
  }
}

const MESSAGES: Record<AppErrorCode, string> = {
  INVALID_LOCATION: 'The location coordinates are invalid. Refresh your location and choose a valid pin.',
  DUPLICATE_CHECK: 'Wait for the duplicate check for this name and pin, then review any suggestions.',
  TOO_FAR: `You need to be within ${MAX_CONTRIBUTE_DISTANCE_M} m of the place to do that.`,
  RATE_LIMIT: `You can add up to ${MAX_NEW_PLACES_PER_DAY} new places per day.`,
  DUPLICATE: 'A similar place already exists nearby. Please check the suggestions first.',
  ALREADY_REVIEWED: `You already reviewed this place. You can review it again after ${REVIEW_COOLDOWN_DAYS} days.`,
  ALREADY_CONFIRMED: 'You already confirmed this place.',
  OWN_PLACE: 'You cannot rate or confirm a place you added yourself.',
  NOT_FOUND: 'We could not find that place.',
  SHARED_READ_ONLY: 'Shared contributions are not enabled yet. No changes were saved.',
  ACCOUNT_CHANGED: 'Your account changed. Please sign in again and retry.',
  SHARED_TESTER_ONLY: 'This account is not approved for shared contribution testing yet.',
  SHARED_OFFLINE: 'Connect to the internet before submitting or refreshing shared information.',
  INVALID_INPUT: 'Some details are invalid. Please check your entry and try again.',
  REVIEW_LIMIT: `You can submit up to ${MAX_REVIEWS_PER_DAY} reviews in 24 hours.`,
  CONFIRM_LIMIT: `You can submit up to ${MAX_CONFIRMATIONS_PER_DAY} direct confirmations in 24 hours.`,
  REPORT_LIMIT: `You can send up to ${MAX_REPORTS_PER_DAY} reports in 24 hours.`,
  ALREADY_REPORTED: 'You already sent this report in the last 24 hours.',
  MODERATOR_ONLY: 'This account is not a moderator.',
}

export function errorMessage(e: unknown): string {
  if (e instanceof LocationError) return e.message
  return e instanceof AppError ? MESSAGES[e.code] : 'Something went wrong. Please try again.'
}
