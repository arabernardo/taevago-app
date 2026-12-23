import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest'
import { installRepositoryAccess } from '@/repositories/access'

const api = vi.hoisted(() => {
  const single = vi.fn()
  const eq = vi.fn()
  const select = vi.fn()
  const update = vi.fn()
  const from = vi.fn()
  return { single, eq, select, update, from }
})
vi.mock('./supabase', () => ({ getSupabaseClient: () => ({ from: api.from }) }))
import { readAccountProfile, updateAccountDisplayName } from './profile'

let owner: string | null
beforeEach(() => {
  vi.resetAllMocks()
  owner = 'account-a'
  installRepositoryAccess(() => owner)
  api.from.mockReturnValue(api)
  api.select.mockReturnValue(api)
  api.eq.mockReturnValue(api)
  api.update.mockReturnValue(api)
  api.single.mockResolvedValue({ data: { id: 'account-a', display_name: 'Alice' }, error: null })
})
afterEach(() => vi.restoreAllMocks())

describe('profile API identity boundaries (mocked provider)', () => {
  it('uses an explicit own-account filter for reads and updates', async () => {
    await expect(readAccountProfile('account-a')).resolves.toEqual({ id: 'account-a', displayName: 'Alice' })
    await expect(updateAccountDisplayName('account-a', ' Alice ')).resolves.toEqual({ id: 'account-a', displayName: 'Alice' })
    expect(api.eq.mock.calls).toEqual([['id', 'account-a'], ['id', 'account-a']])
    expect(api.update).toHaveBeenCalledWith({ display_name: 'Alice' })
  })
  it.each(['account-b', ''])('does not request another account: %s', async id => {
    await expect(readAccountProfile(id)).rejects.toThrow()
    await expect(updateAccountDisplayName(id, 'Other')).rejects.toThrow()
    expect(api.from).not.toHaveBeenCalled()
  })
  it('blocks unauthenticated and offline requests before contacting Supabase', async () => {
    owner = null
    await expect(readAccountProfile('account-a')).rejects.toThrow()
    owner = 'account-a'
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
    await expect(readAccountProfile('account-a')).rejects.toThrow()
    await expect(updateAccountDisplayName('account-a', 'Alice')).rejects.toThrow()
    expect(api.from).not.toHaveBeenCalled()
  })
  it.each(['read', 'update'])('rejects stale %s results after an account switch', async operation => {
    api.single.mockImplementation(async () => {
      owner = 'account-b'
      return { data: { id: 'account-a', display_name: 'Alice' }, error: null }
    })
    const pending = operation === 'read' ? readAccountProfile('account-a') : updateAccountDisplayName('account-a', 'Alice')
    await expect(pending).rejects.toThrow('Account changed')
  })
  it('rejects a mismatched profile returned by the provider', async () => {
    api.single.mockResolvedValue({ data: { id: 'account-b', display_name: 'Other' }, error: null })
    await expect(readAccountProfile('account-a')).rejects.toThrow()
    await expect(updateAccountDisplayName('account-a', 'Alice')).rejects.toThrow()
  })
})
