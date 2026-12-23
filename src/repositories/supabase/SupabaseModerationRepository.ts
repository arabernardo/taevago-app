import type { ModeratedPlace, ModerationItem, ModerationPlaceStatus, ReportOutcome } from '@/types'
import type { ModerationRepository } from '../types'
import { sharedRpc } from './rpc'

const optionalNote = (note?: string) => note?.trim() || null

/** Thin adapter: the database enforces the moderator allowlist and all rules. */
export class SupabaseModerationRepository implements ModerationRepository {
  async isModerator(): Promise<boolean> {
    return (await sharedRpc<boolean>('taevago_is_moderator')) === true
  }

  async listOpenReports(): Promise<ModerationItem[]> {
    const items = await sharedRpc<ModerationItem[]>('taevago_mod_queue')
    return items.map(i => ({
      ...i,
      note: i.note ?? undefined,
      review: i.review ? { ...i.review, comment: i.review.comment ?? undefined } : undefined,
    }))
  }

  async listHiddenOrClosedPlaces(): Promise<ModeratedPlace[]> {
    const places = await sharedRpc<ModeratedPlace[]>('taevago_mod_places')
    return places.map(p => ({ ...p, note: p.note ?? undefined }))
  }

  async setPlaceStatus(placeId: string, status: ModerationPlaceStatus, note?: string): Promise<void> {
    await sharedRpc('taevago_mod_set_place_status', { place_uuid: placeId, new_status: status, note: optionalNote(note) }, true)
  }

  async removeReview(reviewId: string, note?: string): Promise<void> {
    await sharedRpc('taevago_mod_remove_review', { review_uuid: reviewId, note: optionalNote(note) }, true)
  }

  async closeReport(reportId: string, outcome: ReportOutcome, note?: string): Promise<void> {
    await sharedRpc('taevago_mod_close_report', { report_uuid: reportId, outcome, note: optionalNote(note) }, true)
  }
}
