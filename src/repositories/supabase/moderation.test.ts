import { beforeEach, describe, expect, it, vi } from 'vitest'
import { installRepositoryAccess } from '../access'
import { SupabaseModerationRepository } from './SupabaseModerationRepository'
import { MockModerationRepository } from '../mock/MockOthers'
import { AppError } from '@/services/errors'

const rpc = vi.hoisted(() => vi.fn())
const online = vi.hoisted(() => vi.fn(() => true))
vi.mock('@/services/connectivity', () => ({ isDeviceOnline: online }))
vi.mock('@/services/supabase', () => ({ getSupabaseClient: () => ({ rpc }) }))

let user: string | null
beforeEach(() => {
  user = 'mod'
  installRepositoryAccess(() => user)
  rpc.mockReset()
  online.mockReturnValue(true)
})

describe('D5 moderation adapter', () => {
  it('binds every call to the signed-in account', async () => {
    rpc.mockResolvedValue({ data: true, error: null })
    expect(await new SupabaseModerationRepository().isModerator()).toBe(true)
    expect(rpc).toHaveBeenCalledWith('taevago_is_moderator', { expected_owner: 'mod' })
  })

  it('treats anything but true as not a moderator', async () => {
    rpc.mockResolvedValue({ data: false, error: null })
    expect(await new SupabaseModerationRepository().isModerator()).toBe(false)
  })

  it('normalises null note and comment from the queue', async () => {
    rpc.mockResolvedValue({ data: [{
      id: 'r1', reason: 'other', note: null, createdAt: '2026-12-24T00:00:00Z', targetType: 'review', openReportsOnTarget: 1,
      place: { id: 'p1', name: 'CR', status: 'live', storedStatus: 'pending', location: { lat: 14, lng: 121 } },
      review: { id: 'v1', stars: 1, comment: null, createdAt: '2026-12-24T00:00:00Z' },
    }], error: null })
    const [item] = await new SupabaseModerationRepository().listOpenReports()
    expect(item.note).toBeUndefined()
    expect(item.review?.comment).toBeUndefined()
    expect(rpc).toHaveBeenCalledWith('taevago_mod_queue', { expected_owner: 'mod' })
  })

  it('lists hidden or closed places for restoring', async () => {
    rpc.mockResolvedValue({ data: [{ id: 'p1', name: 'CR', storedStatus: 'hidden', location: { lat: 14, lng: 121 }, changedAt: '2026-12-24T00:00:00Z', note: null }], error: null })
    const [place] = await new SupabaseModerationRepository().listHiddenOrClosedPlaces()
    expect(place).toMatchObject({ id: 'p1', storedStatus: 'hidden' })
    expect(place.note).toBeUndefined()
    expect(rpc).toHaveBeenCalledWith('taevago_mod_places', { expected_owner: 'mod' })
  })

  it('sends only IDs, the chosen status/outcome and a trimmed note', async () => {
    rpc.mockResolvedValue({ data: {}, error: null })
    const repo = new SupabaseModerationRepository()
    await repo.setPlaceStatus('p1', 'hidden', '  spam  ')
    await repo.removeReview('v1')
    await repo.closeReport('r1', 'dismissed', '   ')
    expect(rpc.mock.calls).toEqual([
      ['taevago_mod_set_place_status', { place_uuid: 'p1', new_status: 'hidden', note: 'spam', expected_owner: 'mod' }],
      ['taevago_mod_remove_review', { review_uuid: 'v1', note: null, expected_owner: 'mod' }],
      ['taevago_mod_close_report', { report_uuid: 'r1', outcome: 'dismissed', note: null, expected_owner: 'mod' }],
    ])
  })

  it('maps the database refusal to a readable error', async () => {
    rpc.mockResolvedValue({ data: null, error: { message: 'MODERATOR_ONLY', code: '42501' } })
    await expect(new SupabaseModerationRepository().listOpenReports()).rejects.toMatchObject({ code: 'MODERATOR_ONLY' })
  })

  it('fails offline instead of queuing an action', async () => {
    online.mockReturnValue(false)
    await expect(new SupabaseModerationRepository().setPlaceStatus('p1', 'hidden')).rejects.toMatchObject({ code: 'SHARED_OFFLINE' })
    expect(rpc).not.toHaveBeenCalled()
  })

  it('requires a signed-in account', async () => {
    user = null
    await expect(new SupabaseModerationRepository().isModerator()).rejects.toThrow()
    expect(rpc).not.toHaveBeenCalled()
  })
})

describe('local demo has no moderation', () => {
  it('is never a moderator and refuses actions', async () => {
    const repo = new MockModerationRepository()
    expect(await repo.isModerator()).toBe(false)
    await expect(repo.listOpenReports()).rejects.toBeInstanceOf(AppError)
    await expect(repo.setPlaceStatus()).rejects.toMatchObject({ code: 'MODERATOR_ONLY' })
  })
})
