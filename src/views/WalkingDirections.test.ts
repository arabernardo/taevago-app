import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createApp, nextTick, type App } from 'vue'
import { QueryClient, VueQueryPlugin } from '@tanstack/vue-query'
import { walkingDirectionsUrl } from '@/services/navigation'
import type { PlaceView } from '@/types'
import EmergencyPage from './EmergencyPage.vue'
import PlaceDetailPage from './PlaceDetailPage.vue'

const { native, openUrl, loc, refetch } = vi.hoisted(() => ({
  native: vi.fn(), openUrl: vi.fn(),
  loc: {
    position: null as { lat: number; lng: number } | null,
    emergencyIssue: null as string | null, contributionIssue: null as string | null,
    loading: false, requireEmergencyPosition: vi.fn(), refresh: vi.fn(), ensure: vi.fn(),
  },
  refetch: vi.fn(),
}))
vi.mock('@capacitor/core', () => ({ Capacitor: { isNativePlatform: native } }))
vi.mock('@capacitor/app-launcher', () => ({ AppLauncher: { openUrl } }))
vi.mock('@capacitor/geolocation', () => ({ Geolocation: { getCurrentPosition: vi.fn() } }))
vi.mock('@/stores/location', () => ({ useLocationStore: () => loc }))
vi.mock('@/utils/toast', () => ({ showToast: vi.fn() }))
vi.mock('@/components/DemoNotice.vue', () => ({ default: { render: () => null } }))
vi.mock('@/components/LocationNotice.vue', () => ({ default: { render: () => null } }))
vi.mock('@/components/RateModal.vue', () => ({ default: { render: () => null } }))
vi.mock('@/components/ReportModal.vue', () => ({ default: { render: () => null } }))
vi.mock('@/components/StarRating.vue', () => ({ default: { render: () => null } }))
vi.mock('@/composables/queries', async () => {
  const { ref } = await import('vue')
  const place = (id: string, distanceM: number, lat: number) => ({
    id, name: `Sample ${id}`, type: 'public', access: 'free', status: 'live', distanceM,
    location: { lat, lng: 121.0244 }, hours: null, isOpen: true, ratingCount: 0,
    features: {}, score: 0, lastConfirmedAt: '2026-12-01T12:00:00Z',
  }) as PlaceView
  return {
    usePlace: () => ({ data: ref(place('first', 100, 14.555)), isLoading: ref(false), isError: ref(false) }),
    useReviews: () => ({ data: ref([]) }),
    useEmergencyCandidates: () => ({
      data: ref([place('first', 100, 14.555), place('second', 200, 14.556)]),
      isLoading: ref(false), isFetching: ref(false), isError: ref(false), refetch,
    }),
  }
})
vi.mock('@ionic/vue', async () => {
  const { defineComponent, h } = await import('vue')
  const wrap = defineComponent({ setup(_, { slots }) { return () => h('div', slots.default?.()) } })
  const button = defineComponent({
    props: { href: String, disabled: Boolean },
    setup(props, { slots }) {
      return () => props.href ? h('a', { href: props.href, 'aria-disabled': props.disabled }, slots.default?.())
        : h('button', { disabled: props.disabled }, slots.default?.())
    },
  })
  return {
    IonBackButton: wrap, IonBadge: wrap, IonButton: button, IonButtons: wrap, IonCard: wrap,
    IonCardContent: wrap, IonContent: wrap, IonHeader: wrap, IonIcon: wrap, IonItem: wrap, IonLabel: wrap,
    IonList: wrap, IonPage: wrap, IonSpinner: wrap, IonTitle: wrap, IonToolbar: wrap, onIonViewWillEnter: () => {},
  }
})

let app: App | undefined
let root: HTMLElement
let client: QueryClient
const first = { lat: 14.555, lng: 121.0244 }
const second = { lat: 14.556, lng: 121.0244 }
beforeEach(() => {
  root = document.createElement('div')
  document.body.append(root)
  client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } })
  native.mockReset().mockReturnValue(false)
  openUrl.mockReset().mockResolvedValue({ completed: true })
  loc.position = { lat: 14.5547, lng: 121.0244 }
  loc.emergencyIssue = null
  loc.requireEmergencyPosition.mockReset().mockReturnValue(loc.position)
  loc.refresh.mockReset().mockResolvedValue(undefined)
  refetch.mockReset().mockResolvedValue(undefined)
})
afterEach(() => {
  app?.unmount()
  app = undefined
  client.clear()
  root.remove()
})
function mount(detail = false) {
  app = detail ? createApp(PlaceDetailPage, { id: 'first' }) : createApp(EmergencyPage)
  app.use(VueQueryPlugin, { queryClient: client })
  app.mount(root)
}
function directionsControl() {
  return root.querySelector<HTMLElement>('[aria-label^="Take me there"]')!
}

describe('Directions on both restroom screens', () => {
  it('allows a detail link without Taevago GPS and shows distance unavailable', () => {
    loc.position = null
    loc.emergencyIssue = 'Location permission denied'
    mount(true)
    expect(root.textContent).toContain('Distance unavailable')
    expect(directionsControl().getAttribute('href')).toBe(walkingDirectionsUrl(first))
    expect(root.textContent).not.toContain('min walk')
    expect(loc.requireEmergencyPosition).not.toHaveBeenCalled()
  })

  it('updates emergency destination for the next option and blocks a fix that expires on tap', async () => {
    mount()
    expect(directionsControl().getAttribute('href')).toBe(walkingDirectionsUrl(first))
    expect(root.textContent).toContain('Straight-line distance')
    expect(root.textContent).not.toContain('min walk')
    const next = [...root.querySelectorAll('button')].find(b => b.textContent?.includes('Not this one, show next'))!
    next.click()
    await nextTick()
    expect(directionsControl().getAttribute('href')).toBe(walkingDirectionsUrl(second))
    loc.requireEmergencyPosition.mockImplementationOnce(() => { throw new Error('GPS expired') })
    const event = new MouseEvent('click', { bubbles: true, cancelable: true })
    directionsControl().dispatchEvent(event)
    expect(event.defaultPrevented).toBe(true)
    expect(loc.requireEmergencyPosition).toHaveBeenCalledOnce()
    expect(loc.refresh).toHaveBeenCalledOnce()
    expect(openUrl).not.toHaveBeenCalled()
  })

  it('hands a fresh emergency destination to the native launcher', async () => {
    native.mockReturnValue(true)
    mount()
    directionsControl().click()
    await vi.waitFor(() => expect(openUrl).toHaveBeenCalledWith({ url: walkingDirectionsUrl(first) }))
    expect(loc.requireEmergencyPosition).toHaveBeenCalledOnce()
  })
})
