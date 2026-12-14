import { MIN_RATINGS_TO_SHOW_SCORE } from '@/constants/rules'
import type { FeatureKey, FeatureStat, FeatureStats, TrustLevel } from '@/types'

/** Bayesian average: every place starts with PRIOR_WEIGHT "imaginary" ratings of PRIOR_MEAN. */
export const PRIOR_MEAN = 3.5
export const PRIOR_WEIGHT = 5

export function bayesianScore(avg: number, count: number): number {
  return (PRIOR_MEAN * PRIOR_WEIGHT + avg * count) / (PRIOR_WEIGHT + count)
}

export const hasEnoughRatings = (count: number): boolean => count >= MIN_RATINGS_TO_SHOW_SCORE

export type FeatureVerdict = 'yes' | 'no' | 'mixed' | 'unknown'

export function featureVerdict(stat?: FeatureStat): FeatureVerdict {
  if (!stat || stat.total < 2) return 'unknown'
  const ratio = stat.yes / stat.total
  if (ratio >= 0.6) return 'yes'
  if (ratio <= 0.3) return 'no'
  return 'mixed'
}

/** Features most reviewers agree on, strongest first. */
export function confirmedFeatures(stats: FeatureStats, limit = 4): FeatureKey[] {
  return (Object.entries(stats) as [FeatureKey, FeatureStat][])
    .filter(([, s]) => featureVerdict(s) === 'yes')
    .sort((a, b) => b[1].yes - a[1].yes)
    .slice(0, limit)
    .map(([k]) => k)
}

export function trustLevelFor(approvedContributions: number): TrustLevel {
  if (approvedContributions >= 25) return 'tae_hero'
  if (approvedContributions >= 5) return 'regular'
  return 'newcomer'
}

export const TRUST_THRESHOLDS = { regular: 5, tae_hero: 25 } as const
