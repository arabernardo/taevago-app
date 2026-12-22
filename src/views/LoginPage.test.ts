import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createApp, nextTick, reactive, computed, type App } from 'vue'
import { createRouter, createMemoryHistory, type Router } from 'vue-router'
import LoginPage from './LoginPage.vue'
import type { Session } from '@supabase/supabase-js'
import type { AuthStatus } from '@/types/auth'

const mock = vi.hoisted(() => ({ login: vi.fn(), logout: vi.fn(), initialize: vi.fn(), reconcileSession: vi.fn() }))
const auth = reactive({
  status: 'signed-out' as AuthStatus, hasSession: false, busy: false, recoveryPending: false,
  user: null as Session['user'] | null, session: null as Session | null, sessionChecking: false, ...mock,
})
const canAccessCore = () => auth.hasSession && !!auth.user?.email_confirmed_at && !auth.recoveryPending && (auth.session?.expires_at ?? 0) > Date.now() / 1000
const gate = reactive({ coreAllowed: computed(canAccessCore), canAccessCore })
vi.mock('@/stores/auth', () => ({ useAuthStore: () => new Proxy(auth, { get(target, key, receiver) { return key === 'coreAllowed' ? gate.coreAllowed : key === 'canAccessCore' ? gate.canAccessCore : Reflect.get(target, key, receiver) } }) }))
vi.mock('@ionic/vue', async () => {
  const { defineComponent, h } = await import('vue')
  const wrapper = defineComponent({ setup(_, { slots }) { return () => h('div', slots.default?.()) } })
  return { IonPage: wrapper, IonContent: wrapper, onIonViewWillLeave: () => {} }
})
let app: App
let root: HTMLElement
let router: Router
function setSession(verified = true, expired = false) {
  auth.user = { id: 'a', email_confirmed_at: verified ? '2026-12-22T00:00:00Z' : undefined } as Session['user']
  auth.session = { user: auth.user, expires_at: Date.now() / 1000 + (expired ? -60 : 3600) } as Session
  auth.hasSession = true
  auth.status = 'signed-in'
}
beforeEach(async () => {
  vi.resetAllMocks()
  Object.assign(auth, { status: 'signed-out', hasSession: false, busy: false, recoveryPending: false, user: null, session: null })
  mock.initialize.mockResolvedValue(undefined)
  root = document.createElement('div')
  document.body.append(root)
  router = createRouter({ history: createMemoryHistory(), routes: ['/login', '/welcome', '/register', '/tabs/explore'].map(path => ({ path, component: LoginPage })) })
  await router.push('/login')
  app = createApp(LoginPage).use(router)
  app.mount(root)
})
afterEach(() => { app.unmount(); root.remove(); vi.restoreAllMocks() })
function fill(id: string, value: string) {
  const el = root.querySelector<HTMLInputElement>('#' + id)!
  el.value = value
  el.dispatchEvent(new Event('input', { bubbles: true }))
}
async function valid() { fill('login-email', 'a@example.com'); fill('login-password', ' password '); await nextTick() }
function submit() { root.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })) }
describe('login screen', () => {
  it('blocks invalid submission', async () => { submit(); await nextTick(); expect(mock.login).not.toHaveBeenCalled(); expect(root.textContent).toContain('Enter your password') })
  it('submits once and navigates after a verified session', async () => {
    mock.login.mockImplementation(async () => { setSession() })
    await valid(); submit(); submit()
    await vi.waitFor(() => expect(router.currentRoute.value.path).toBe('/tabs/explore'))
    expect(mock.login).toHaveBeenCalledOnce()
    expect(mock.login).toHaveBeenCalledWith('a@example.com', ' password ')
  })
  it('clears password and hides provider errors', async () => {
    mock.login.mockRejectedValue(new Error('private detail'))
    await valid(); submit()
    await vi.waitFor(() => expect(root.textContent).toContain('Could not log in'))
    expect(root.textContent).not.toContain('private detail')
    expect(root.querySelector<HTMLInputElement>('#login-password')!.value).toBe('')
  })
  it('blocks offline login', async () => {
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
    await valid(); submit(); await nextTick()
    expect(mock.login).not.toHaveBeenCalled()
    expect(root.textContent).toContain('You are offline')
  })
  it.each(['unverified', 'expired', 'recovery'])('does not navigate with %s session', async kind => {
    mock.login.mockImplementation(async () => { setSession(kind !== 'unverified', kind === 'expired'); auth.recoveryPending = kind === 'recovery' })
    await valid(); submit()
    await vi.waitFor(() => expect(root.textContent).toContain('Could not establish a verified session'))
    expect(router.currentRoute.value.path).toBe('/login')
    expect(root.textContent).not.toContain('Continue to Taevago')
  })
  it('toggles password visibility', async () => {
    root.querySelector<HTMLButtonElement>('button[aria-controls=login-password]')!.click()
    await nextTick()
    expect(root.querySelector<HTMLInputElement>('#login-password')!.type).toBe('text')
  })
  it('automatically enters Explore for an existing verified session', async () => {
    setSession()
    await vi.waitFor(() => expect(router.currentRoute.value.path).toBe('/tabs/explore'))
    expect(root.textContent).not.toContain('Continue to Taevago')
  })
  it('allows signout for an ineligible existing session', async () => {
    setSession(false); await nextTick()
    mock.logout.mockImplementation(async () => { auth.hasSession = false; auth.status = 'signed-out'; auth.session = null; auth.user = null })
    root.querySelector<HTMLButtonElement>('.sign-out')!.click()
    await vi.waitFor(() => expect(root.querySelector('#login-password')).not.toBeNull())
    expect(mock.logout).toHaveBeenCalledOnce()
  })
})
