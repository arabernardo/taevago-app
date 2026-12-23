import { getSupabaseClient } from '@/services/supabase'
import { isDeviceOnline } from '@/services/connectivity'
import { AppError, type AppErrorCode } from '@/services/errors'
import { assertRepositoryOwner, requireRepositoryAccess } from '../access'

const knownErrors = new Set<AppErrorCode>([
  'TOO_FAR', 'INVALID_LOCATION', 'RATE_LIMIT', 'DUPLICATE',
  'ALREADY_REVIEWED', 'ALREADY_CONFIRMED', 'OWN_PLACE', 'NOT_FOUND',
  'ACCOUNT_CHANGED', 'SHARED_TESTER_ONLY', 'INVALID_INPUT', 'REVIEW_LIMIT', 'CONFIRM_LIMIT', 'REPORT_LIMIT', 'ALREADY_REPORTED', 'MODERATOR_ONLY',
])

/** No demo fallback. A failed shared request must not look like a successful local save. */
export async function sharedRpc<T>(name: string, args: Record<string, unknown> = {}, write = false): Promise<T> {
  const owner = requireRepositoryAccess()
  if (!owner) throw new Error('A verified account is required.')
  if (!isDeviceOnline()) throw new AppError('SHARED_OFFLINE')
  // The server compares this expected identity with auth.uid() at execution.
  const { data, error } = await getSupabaseClient().rpc(name, { ...args, expected_owner: owner })
  assertRepositoryOwner(owner)
  if (error) {
    if (knownErrors.has(error.message as AppErrorCode)) throw new AppError(error.message as AppErrorCode)
    if (write && error.code === '42501') throw new AppError('SHARED_READ_ONLY')
    if (['22023', '22P02', '22003', '23502', '23514'].includes(error.code)) throw new AppError('INVALID_INPUT')
    throw new Error('Shared database request failed.')
  }
  if (data == null) throw new Error('Shared database returned no result.')
  return data as T
}
