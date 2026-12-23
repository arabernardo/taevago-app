import { useMutation, useQuery, useQueryClient } from '@tanstack/vue-query'
import { moderationRepo } from '@/repositories'
import { assertRepositoryOwner, requireRepositoryAccess } from '@/repositories/access'
import type { ModerationPlaceStatus, ReportOutcome } from '@/types'

// App.vue clears every query when the account changes, so a cached "is moderator"
// answer never carries over to another account. The database rechecks anyway.
export function useIsModerator() {
  return useQuery({
    queryKey: ['moderation', 'is-moderator'] as const,
    queryFn: () => moderationRepo.isModerator(),
    networkMode: 'online',
    retry: false,
    staleTime: 5 * 60_000,
  })
}

export function useModerationQueue(enabled: () => boolean) {
  return useQuery({
    queryKey: ['moderation', 'queue'] as const,
    queryFn: () => moderationRepo.listOpenReports(),
    enabled,
    networkMode: 'online',
    retry: false,
  })
}

export function useModeratedPlaces(enabled: () => boolean) {
  return useQuery({
    queryKey: ['moderation', 'places'] as const,
    queryFn: () => moderationRepo.listHiddenOrClosedPlaces(),
    enabled,
    networkMode: 'online',
    retry: false,
  })
}

export type ModerationAction =
  | { kind: 'place-status'; placeId: string; status: ModerationPlaceStatus }
  | { kind: 'remove-review'; reviewId: string }
  | { kind: 'close-report'; reportId: string; outcome: ReportOutcome }

export function useModerationAction() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ action, note, owner }: { action: ModerationAction; note?: string; owner: string | undefined }) => {
      assertRepositoryOwner(owner)
      switch (action.kind) {
        case 'place-status': return moderationRepo.setPlaceStatus(action.placeId, action.status, note)
        case 'remove-review': return moderationRepo.removeReview(action.reviewId, note)
        case 'close-report': return moderationRepo.closeReport(action.reportId, action.outcome, note)
      }
    },
    // Moderation changes what everyone sees and the creator's points.
    onSettled: () => Promise.all([
      qc.invalidateQueries({ queryKey: ['moderation', 'queue'] }),
      qc.invalidateQueries({ queryKey: ['moderation', 'places'] }),
      qc.invalidateQueries({ queryKey: ['places'] }),
      qc.invalidateQueries({ queryKey: ['reviews'] }),
      qc.invalidateQueries({ queryKey: ['me'] }),
    ]),
  })
}

export const currentOwner = () => requireRepositoryAccess()
