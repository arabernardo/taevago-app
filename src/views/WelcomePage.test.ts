import { afterEach, describe, expect, it, vi } from 'vitest'
import { createApp, h, nextTick, type App } from 'vue'
import { createRouter, createMemoryHistory, RouterView } from 'vue-router'
import WelcomePage from './WelcomePage.vue'
import LoginPage from './LoginPage.vue'
vi.mock('@/services/auth', () => ({ authService: { subscribe: () => () => {}, restoreSession: async () => null } }))
import RegisterPage from './RegisterPage.vue'
import { createPinia } from 'pinia'
import { isAuthPreviewRoute } from '@/config/authRoutes'

vi.mock('@ionic/vue', async () => {
  const { defineComponent, h } = await import('vue')
  const wrapper = defineComponent({ setup(_, { slots }) { return () => h('div', slots.default?.()) } })
  return { IonPage: wrapper, IonContent: wrapper, IonIcon: wrapper, onIonViewWillLeave: () => {} }
})

let app: App | undefined
let root: HTMLElement | undefined
afterEach(() => { app?.unmount(); root?.remove(); app = undefined; root = undefined })

describe('account-first welcome preview', () => {
  it.each([['Create an account', '/register'], ['Log in', '/login']])('links %s to %s without guest access', async (label, path) => {
    const router = createRouter({ history: createMemoryHistory(), routes: [
      { path: '/welcome', component: WelcomePage },
      { path: '/register', component: RegisterPage },
      { path: '/login', component: LoginPage },
    ] })
    await router.push('/welcome')
    await router.isReady()
    root = document.createElement('div')
    document.body.append(root)
    app = createApp({ render: () => h(RouterView) }).use(router).use(createPinia())
    app.mount(root)
    const links = [...root.querySelectorAll('a')]
    expect(links.map(link => link.getAttribute('href'))).toEqual(['/register', '/login'])
    expect(root.querySelector('img')?.getAttribute('src')).toContain('icons/icon-192.png')
    expect(root.querySelector('h1')?.textContent).toContain('When nature calls')
    links.find(link => link.textContent?.trim() === label)?.click()
    await vi.waitFor(() => expect(router.currentRoute.value.path).toBe(path))
    await nextTick()
    expect(root.textContent).toContain('Back to welcome')
    expect(root.textContent).toContain(path === '/register' ? 'Join Taevago' : 'Welcome back!')
  })
  it('recognizes only staged public paths, not core or unknown routes', () => {
    for (const path of ['/welcome', '/login/', '/REGISTER', '/forgot-password', '/reset-password', '/verify-email', '/auth/callback', '/auth/google-callback']) expect(isAuthPreviewRoute(path)).toBe(true)
    for (const path of ['/', '/tabs/explore', '/emergency', '/register/unknown', '/auth/unknown']) expect(isAuthPreviewRoute(path)).toBe(false)
  })
})
