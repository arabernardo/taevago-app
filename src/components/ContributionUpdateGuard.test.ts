import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createApp, h, nextTick, ref, type App } from 'vue'
import { QueryClient, VueQueryPlugin } from '@tanstack/vue-query'
import { hasUpdateBlockers } from '@/composables/useUpdateGuard'
import type { PlaceDetailView, Report } from '@/types'
import RateModal from './RateModal.vue'
import ReportModal from './ReportModal.vue'

const { createReport } = vi.hoisted(() => ({ createReport: vi.fn() }))
vi.mock('@/repositories', () => ({ reportRepo: { create: createReport }, reviewRepo: { create: vi.fn() } }))
vi.mock('@/stores/location', () => ({ useLocationStore: () => ({
  contributionIssue: null, refresh: vi.fn(async () => {}), requireContributionPosition: vi.fn(),
}) }))
vi.mock('@/utils/toast', () => ({ showToast: vi.fn() }))
vi.mock('./LocationNotice.vue', () => ({ default: { render: () => null } }))
vi.mock('./FeatureChips.vue', () => ({ default: { render: () => null } }))
vi.mock('./StarRating.vue', () => ({ default: { render: () => null } }))
vi.mock('@ionic/vue', async () => {
  const { defineComponent, h } = await import('vue')
  const wrapper = defineComponent({ setup(_, { slots }) { return () => h('div', slots.default?.()) } })
  const button = defineComponent({ setup(_, { slots }) { return () => h('button', { type: 'button' }, slots.default?.()) } })
  return {
    IonButton: button, IonButtons: wrapper, IonContent: wrapper, IonHeader: wrapper,
    IonModal: wrapper, IonTextarea: wrapper, IonTitle: wrapper, IonToolbar: wrapper,
    IonItem: wrapper, IonRadio: wrapper, IonRadioGroup: wrapper,
  }
})

let root: HTMLElement
let app: App | undefined
let client: QueryClient
beforeEach(() => {
  createReport.mockReset()
  root = document.createElement('div')
  document.body.append(root)
  client = new QueryClient({ defaultOptions: { mutations: { retry: false } } })
})
afterEach(() => {
  app?.unmount()
  app = undefined
  client.clear()
  root.remove()
})
function mount(render: () => ReturnType<typeof h>) {
  app = createApp({ setup: () => render })
  app.use(VueQueryPlugin, { queryClient: client })
  app.mount(root)
}

describe('contribution dialogs protect against PWA reload', () => {
  it('locks the rating editor while open and releases after close', async () => {
    const open = ref(false)
    mount(() => h(RateModal, { open: open.value, place: { id: 'p1', name: 'Sample' } as PlaceDetailView }))
    expect(hasUpdateBlockers.value).toBe(false)
    open.value = true
    await nextTick()
    expect(hasUpdateBlockers.value).toBe(true)
    open.value = false
    await nextTick()
    expect(hasUpdateBlockers.value).toBe(false)
  })

  it('keeps the report lock during submission even when the dialog closes', async () => {
    let finish!: (report: Report) => void
    createReport.mockImplementation(() => new Promise<Report>(resolve => { finish = resolve }))
    const open = ref(true)
    mount(() => h(ReportModal, { open: open.value, placeId: 'p1', initialReason: 'closed' }))
    expect(hasUpdateBlockers.value).toBe(true)
    const send = [...root.querySelectorAll('button')].find(b => b.textContent?.trim() === 'Send')!
    send.click()
    await vi.waitFor(() => expect(createReport).toHaveBeenCalledOnce())
    open.value = false
    await nextTick()
    expect(hasUpdateBlockers.value).toBe(true)
    finish({ id: 'r1' } as Report)
    await vi.waitFor(() => expect(hasUpdateBlockers.value).toBe(false))
  })
})
