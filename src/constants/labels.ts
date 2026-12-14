import type { AccessType, FeatureKey, PlaceType, ReportReason, TrustLevel } from '@/types'

export const PLACE_TYPE_LABEL: Record<PlaceType, string> = {
  mall: 'Mall',
  gas_station: 'Gas station',
  restaurant: 'Restaurant / cafe',
  park: 'Park',
  terminal: 'Terminal',
  public: 'Public CR',
  other: 'Other',
}

export const ACCESS_LABEL: Record<AccessType, string> = {
  free: 'Free',
  paid: 'Paid',
  customers_only: 'Customers only',
  needs_key: 'Ask staff for key',
}

export const FEATURE_LABEL: Record<FeatureKey, { label: string; emoji: string }> = {
  bidet: { label: 'Bidet / Tabo', emoji: '🚿' },
  tissue: { label: 'Has tissue', emoji: '🧻' },
  soap: { label: 'Has soap', emoji: '🧼' },
  pwd: { label: 'PWD-friendly', emoji: '♿' },
  baby_changing: { label: 'Baby changing', emoji: '👶' },
  gender_neutral: { label: 'Gender-neutral', emoji: '🚻' },
  no_queue: { label: 'No queue', emoji: '⚡' },
}

export const REPORT_REASON_LABEL: Record<ReportReason, string> = {
  closed: 'It is closed / no longer exists',
  wrong_location: 'Wrong location',
  dirty: 'Very dirty or unsafe',
  no_longer_free: 'Price or access changed',
  inappropriate_photo: 'Inappropriate photo',
  other: 'Something else',
}

export const TRUST_LABEL: Record<TrustLevel, string> = {
  newcomer: '🆕 Newcomer',
  regular: '🚽 Regular',
  tae_hero: '👑 Tae Hero',
}
