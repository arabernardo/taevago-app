import { isDeviceOnline } from '@/services/connectivity'
import { getSupabaseClient } from './supabase'
import { assertRepositoryOwner, requireRepositoryAccess } from '@/repositories/access'

export type AccountProfile = { id: string; displayName: string }

export async function readAccountProfile(owner: string): Promise<AccountProfile> {
  if (!isDeviceOnline()) throw new Error('Connect to the internet to load your profile.')
  if (requireRepositoryAccess() !== owner) throw new Error('Account unavailable')
  const { data, error } = await getSupabaseClient().from('profiles')
    .select('id, display_name').eq('id', owner).single()
  assertRepositoryOwner(owner)
  if (error || !data || data.id !== owner || typeof data.display_name !== 'string' || !data.display_name.trim()) {
    throw new Error('Could not load your account profile.')
  }
  return { id: data.id, displayName: data.display_name }
}

export function validateDisplayName(value: string): string {
  const size = Array.from(value.trim()).length
  return size < 1 || size > 80 ? 'Enter a display name between 1 and 80 characters.' : ''
}
export async function updateAccountDisplayName(owner: string, value: string): Promise<AccountProfile> {
  if (!isDeviceOnline()) throw new Error('Connect to the internet to update your profile.')
  if (validateDisplayName(value) || requireRepositoryAccess() !== owner) throw new Error('Invalid profile update')
  const { data, error } = await getSupabaseClient().from('profiles')
    .update({ display_name: value.trim() }).eq('id', owner).select('id, display_name').single()
  assertRepositoryOwner(owner)
  if (error || !data || data.id !== owner || typeof data.display_name !== 'string') throw new Error('Could not update your profile.')
  return { id: data.id, displayName: data.display_name }
}
