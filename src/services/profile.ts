import { getSupabaseClient } from './supabase'
import { assertRepositoryOwner, requireRepositoryAccess } from '@/repositories/access'

export type AccountProfile = { id: string; displayName: string }

export async function readAccountProfile(owner: string): Promise<AccountProfile> {
  if (requireRepositoryAccess() !== owner) throw new Error('Account unavailable')
  const { data, error } = await getSupabaseClient().from('profiles')
    .select('id, display_name').eq('id', owner).single()
  assertRepositoryOwner(owner)
  if (error || !data || data.id !== owner || typeof data.display_name !== 'string' || !data.display_name.trim()) {
    throw new Error('Could not load your account profile.')
  }
  return { id: data.id, displayName: data.display_name }
}
