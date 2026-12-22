import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createApp, nextTick, type App } from 'vue'
import { createRouter, createMemoryHistory } from 'vue-router'
import RegisterPage from './RegisterPage.vue'
const auth = vi.hoisted(() => ({ busy: false, register: vi.fn(), logout: vi.fn() }))
vi.mock('@/stores/auth', () => ({ useAuthStore: () => auth }))
vi.mock('@ionic/vue', async () => {
  const { defineComponent, h } = await import('vue')
  const wrapper = defineComponent({ setup(_, { slots }) { return () => h('div', slots.default?.()) } })
  return { IonPage: wrapper, IonContent: wrapper, onIonViewWillLeave: () => {} }
})
let app: App
let root: HTMLElement
beforeEach(async () => {
  vi.resetAllMocks()
  root = document.createElement('div')
  document.body.append(root)
  const router = createRouter({ history: createMemoryHistory(), routes: ['/register', '/login', '/welcome'].map(path => ({ path, component: RegisterPage })) })
  await router.push('/register')
  app = createApp(RegisterPage).use(router)
  app.mount(root)
})
afterEach(() => { app.unmount(); root.remove(); vi.restoreAllMocks() })
function fill(id: string, value: string) {
  const el = root.querySelector<HTMLInputElement>('#' + id)!
  el.value = value
  el.dispatchEvent(new Event('input', { bubbles: true }))
}
async function valid() {
  fill('display-name', ' Alice ')
  fill('email', 'alice@example.com')
  fill('password', 'password123')
  fill('confirmation', 'password123')
  root.querySelector<HTMLInputElement>('input[type=checkbox]')!.click()
  await nextTick()
}
function submit() { root.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })) }
describe('registration screen', () => {
  it('blocks invalid submission', async () => { submit(); await nextTick(); expect(auth.register).not.toHaveBeenCalled(); expect(root.textContent).toContain('Passwords must match') })
  it('submits once and shows neutral email instructions', async () => {
    auth.register.mockResolvedValue({ needsEmailVerification: true })
    await valid(); submit(); submit()
    await vi.waitFor(() => expect(root.textContent).toContain('Check your email'))
    expect(auth.register).toHaveBeenCalledOnce()
    expect(auth.register).toHaveBeenCalledWith({ displayName: 'Alice', email: 'alice@example.com', password: 'password123' })
    expect(root.querySelector('#password')).toBeNull()
  })
  it('shows a safe failure and clears passwords', async () => {
    auth.register.mockRejectedValue(new Error('private detail'))
    await valid(); submit()
    await vi.waitFor(() => expect(root.textContent).toContain('Could not complete registration'))
    expect(root.textContent).not.toContain('private detail')
    expect(root.querySelector<HTMLInputElement>('#password')!.value).toBe('')
  })
  it('blocks offline signup', async () => {
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
    await valid(); submit(); await nextTick()
    expect(auth.register).not.toHaveBeenCalled()
    expect(root.textContent).toContain('You are offline')
  })
  it('rejects immediate session when verification is required', async () => {
    auth.register.mockResolvedValue({ needsEmailVerification: false })
    auth.logout.mockResolvedValue(undefined)
    await valid(); submit()
    await vi.waitFor(() => expect(root.textContent).toContain('Could not complete registration'))
    expect(auth.logout).toHaveBeenCalledOnce()
  })
  it('toggles password visibility', async () => {
    root.querySelector<HTMLButtonElement>('button[aria-controls=password]')!.click()
    await nextTick()
    expect(root.querySelector<HTMLInputElement>('#password')!.type).toBe('text')
  })
})
