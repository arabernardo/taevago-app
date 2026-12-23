import { getSupabaseClient } from '@/services/supabase'
import { AppError, type AppErrorCode } from '@/services/errors'
import { assertRepositoryOwner, requireRepositoryAccess } from '../access'

const knownErrors = new Set<AppErrorCode>([
  'TOO_FAR', 'INVALID_LOCATION', 'RATE_LIMIT', 'DUPLICATE',
  'ALREADY_REVIEWED', 'ALREADY_CONFIRMED', 'OWN_PLACE', 'NOT_FOUND',
])

/** No demo fallback. A failed shared request must not look like a successful local save. */
export async function sharedRpc<T>(name: string, args: Record<string, unknown> = {}, write = false): Promise<T> {
  const owner = requireRepositoryAccess()
  if (!owner) throw new Error('A verified account is required.')
  const { data, error } = await getSupabaseClient().rpc(name, args)
  assertRepositoryOwner(owner)
  if (error) {
    if (write && error.code === '42501') throw new AppError('SHARED_READ_ONLY')
    if (knownErrors.has(error.message as AppErrorCode)) throw new AppError(error.message as AppErrorCode)
    throw new Error('Shared database request failed.')
  }
  if (data == null) throw new Error('Shared database returned no result.')
  return data as T
}
