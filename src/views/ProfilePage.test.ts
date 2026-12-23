import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createApp, nextTick, reactive, ref, type App } from 'vue'
import { QueryClient, VueQueryPlugin } from '@tanstack/vue-query'
import ProfilePage from './ProfilePage.vue'
import { accountProfileQuery } from '@/composables/accountProfile'
import type { AccountProfile } from '@/services/profile'

const { read } = vi.hoisted(() => ({ read: vi.fn() }))
vi.mock('@/services/profile', () => ({ readAccountProfile: read }))
const auth = reactive({ user: { id: 'a' }, coreAllowed: true })
vi.mock('@/stores/auth', () => ({ useAuthStore: () => auth }))
vi.mock('@/composables/queries', () => ({
  useMe: () => ({ data: ref({ trustLevel: 'newcomer', points: 0, contributions: { places: 0, reviews: 0, confirmations: 0 } }) }),
}))
vi.mock('@/components/DemoNotice.vue', () => ({ default: { render: () => null } }))
vi.mock('@/components/OfflineBanner.vue', () => ({ default: { render: () => null } }))
vi.mock('@ionic/vue', async () => {
  const { defineComponent, h } = await import('vue')
  const wrapper = defineComponent({ setup(_, { slots }) { return () => h('div', slots.default?.()) } })
  return Object.fromEntries(['IonBadge', 'IonButton', 'IonButtons', 'IonIcon', 'IonCard', 'IonCardContent', 'IonContent', 'IonHeader', 'IonItem', 'IonLabel', 'IonList', 'IonNote', 'IonPage', 'IonProgressBar', 'IonSpinner', 'IonTitle', 'IonToolbar'].map(name => [name, wrapper]))
})
let app: App
let root: HTMLElement
let client: QueryClient
function mount() {
  app = createApp(ProfilePage).use(VueQueryPlugin, { queryClient: client })
  app.mount(root)
}
function heading() { return root.querySelector('h2')?.textContent }
beforeEach(() => {
  read.mockReset()
  auth.user.id = 'a'
  auth.coreAllowed = true
  root = document.createElement('div')
  document.body.append(root)
  client = new QueryClient()
})
afterEach(() => { app?.unmount(); client.clear(); root.remove(); vi.restoreAllMocks() })

describe('Authenticated Profile name', () => {
  it('shows a neutral loading message rather than a fake name, then displays the actual name', async () => {
    let finish!: (profile: AccountProfile) => void
    read.mockImplementation(() => new Promise<AccountProfile>(resolve => { finish = resolve }))
    mount()
    expect(heading()).toBe('Loading your name…')
    expect(root.textContent).not.toContain('Tae Hero')
    finish({ id: 'a', displayName: 'Actual Name' })
    await vi.waitFor(() => expect(heading()).toBe('Actual Name'))
  })
  it('uses the prefetched name immediately and updates from the Settings cache', async () => {
    read.mockResolvedValue({ id: 'a', displayName: 'Existing Name' })
    await client.prefetchQuery(accountProfileQuery('a'))
    mount()
    expect(heading()).toBe('Existing Name')
    expect(read).toHaveBeenCalledOnce()
    client.setQueryData(accountProfileQuery('a').queryKey, { id: 'a', displayName: 'Renamed' })
    await vi.waitFor(() => expect(heading()).toBe('Renamed'))
  })
  it('never shows the previous account name while the next account is loading', async () => {
    client.setQueryData(accountProfileQuery('a').queryKey, { id: 'a', displayName: 'Previous Account' })
    read.mockImplementation(() => new Promise(() => {}))
    mount()
    expect(heading()).toBe('Previous Account')
    auth.user.id = 'b'
    await nextTick()
    expect(heading()).toBe('Loading your name…')
    expect(root.textContent).not.toContain('Previous Account')
  })
  it('keeps the cached name when offline, and uses a neutral unavailable name without cache', async () => {
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
    client.setQueryData(accountProfileQuery('a').queryKey, { id: 'a', displayName: 'Cached Name' })
    mount()
    expect(heading()).toBe('Cached Name')
    auth.user.id = 'b'
    await nextTick()
    expect(heading()).toBe('Name unavailable')
    expect(read).not.toHaveBeenCalled()
  })
  it('shows a retry option if the profile cannot be loaded', async () => {
    read.mockRejectedValue(new Error('unavailable'))
    mount()
    await vi.waitFor(() => expect(heading()).toBe('Name unavailable'))
    expect(root.textContent).toContain('Retry')
  })
})
