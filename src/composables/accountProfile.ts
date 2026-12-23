import { queryOptions } from '@tanstack/vue-query'
import { readAccountProfile } from '@/services/profile'

// Keep the authenticated account's name in memory, never in shared demo data.
// App.vue clears all queries when the account changes or loses core access.
export function accountProfileQuery(owner: string) {
  return queryOptions({
    queryKey: ['account-profile', owner] as const,
    queryFn: () => readAccountProfile(owner),
    networkMode: 'online',
    retry: false,
    staleTime: 60_000,
    gcTime: 30 * 60_000,
  })
}
