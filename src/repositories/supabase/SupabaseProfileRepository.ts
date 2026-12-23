import type { Profile } from '@/types'
import type { ProfileRepository } from '../types'
import { requireRepositoryAccess } from '../access'
import { sharedRpc } from './rpc'

export class SupabaseProfileRepository implements ProfileRepository {
  async getMe(): Promise<Profile> {
    const owner = requireRepositoryAccess()
    const profile = await sharedRpc<Profile>('taevago_me')
    if (profile.id !== owner) throw new Error('Account changed during request.')
    return profile
  }
}
