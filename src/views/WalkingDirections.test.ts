import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createApp, nextTick, reactive, type App } from 'vue'
import { QueryClient, VueQueryPlugin } from '@tanstack/vue-query'
import { walkingDirectionsUrl } from '@/services/navigation'
import type { PlaceView } from '@/types'
import EmergencyPage from './EmergencyPage.vue'
import PlaceDetailPage from './PlaceDetailPage.vue'

const { native, openUrl, loc, refetch, fixtures } = vi.hoisted(() => ({
  native: vi.fn(), openUrl: vi.fn(),
  loc: {
    position: null as { lat: number; lng: number } | null,
    emergencyIssue: null as string | null, contributionIssue: null as string | null,
    loading: false, clockMinute: 0, requireEmergencyPosition: vi.fn(), refresh: vi.fn(), ensure: vi.fn(),
  },
  refetch: vi.fn(),
  fixtures: { places: [] as PlaceView[], detail: null as PlaceView | null,
    origin: { lat: 14.5547, lng: 121.0244 } as { lat: number; lng: number } | null, fetching: false },
}))
vi.mock('@capacitor/core', () => ({ Capacitor: { isNativePlatform: native } }))
vi.mock('@capacitor/app-launcher', () => ({ AppLauncher: { openUrl } }))
vi.mock('@capacitor/geolocation', () => ({ Geolocation: { getCurrentPosition: vi.fn() } }))
vi.mock('@/stores/location', async () => {
  const { reactive } = await import('vue')
  const store = reactive(loc)
  return { useLocationStore: () => store }
})
vi.mock('@/utils/toast', () => ({ showToast: vi.fn() }))
vi.mock('@/components/DemoNotice.vue', () => ({ default: { render: () => null } }))
vi.mock('@/components/LocationNotice.vue', () => ({ default: { render: () => null } }))
vi.mock('@/components/RateModal.vue', () => ({ default: { render: () => null } }))
vi.mock('@/components/ReportModal.vue', () => ({ default: { render: () => null } }))
vi.mock('@/components/StarRating.vue', () => ({ default: { render: () => null } }))
vi.mock('@/composables/queries', async () => {
  const { ref, computed, reactive } = await import('vue')
  const state = reactive(fixtures)
  return {
    usePlace: () => ({ data: ref(fixtures.detail), isLoading: ref(false), isError: ref(false) }),
    useReviews: () => ({ data: ref([]) }),
    useEmergencyCandidates: () => ({
      data: computed(() => state.origin ? { origin: state.origin, places: state.places } : undefined),
      isLoading: ref(false), isFetching: computed(() => state.fetching), isError: ref(false), refetch,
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
function sample(id: string, distanceM: number, location: PlaceView['location'], hours: PlaceView['hours'] = { kind: 'always' }): PlaceView {
  return { id, name: `Sample ${id}`, type: 'public', access: 'free', status: 'live', distanceM, location,
    hours, availability: { state: 'unknown' }, ratingCount: 0, ratingAvg: 0, features: {}, score: 3.5,
    lastConfirmedAt: '2026-12-17T12:00:00Z', createdAt: '2026-12-01T12:00:00Z', confirmedBy: ['someone'],
    createdBy: 'other', confirmationsNeeded: 0, source: 'user' }
}
function byText(label: string) {
  return [...root.querySelectorAll('button')].find(button => button.textContent?.includes(label))!
}
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-12-18T01:00:00Z'))
  fixtures.places = [sample('first', 100, first), sample('second', 200, second)]
  fixtures.detail = sample('first', 100, first, null)
  fixtures.origin = { lat: 14.5547, lng: 121.0244 }
  fixtures.fetching = false
  reactive(loc).clockMinute = Date.now()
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
  vi.useRealTimers()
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
    expect(root.textContent).toContain('Hours unknown')
    expect(root.textContent).not.toContain('Open 24 hours')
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

  it('keeps the selected next option through a changed GPS origin and pending results', async () => {
    native.mockReturnValue(true)
    mount()
    byText('Not this one, show next').click()
    await nextTick()
    directionsControl().click()
    await vi.waitFor(() => expect(openUrl).toHaveBeenCalledWith({ url: walkingDirectionsUrl(second) }))
    const newOrigin = { lat: 14.555, lng: 121.0244 }
    reactive(loc).position = newOrigin
    reactive(fixtures).fetching = true
    reactive(fixtures).origin = null
    await nextTick()
    expect(directionsControl()).toBeNull()
    reactive(fixtures).origin = newOrigin
    reactive(fixtures).fetching = false
    await nextTick()
    expect(root.textContent).toContain('Sample second')
    expect(root.textContent).toContain('2 of 2')
    expect(directionsControl()).not.toBeNull()
  })

  it('remembers the initially suggested option on launch even if fresh results reorder it', async () => {
    native.mockReturnValue(true)
    mount()
    directionsControl().click()
    await vi.waitFor(() => expect(openUrl).toHaveBeenCalledWith({ url: walkingDirectionsUrl(first) }))
    const newOrigin = { lat: 14.555, lng: 121.0244 }
    reactive(loc).position = newOrigin
    reactive(fixtures).fetching = true
    reactive(fixtures).origin = null
    await nextTick()
    reactive(fixtures).places = [sample('first', 400, first), sample('second', 100, second)]
    reactive(fixtures).origin = newOrigin
    reactive(fixtures).fetching = false
    await nextTick()
    expect(root.textContent).toContain('Sample first')
    expect(root.textContent).toContain('2 of 2')
  })

  it('drops the previous choice when a settled current-origin search excludes it', async () => {
    mount()
    byText('Not this one, show next').click()
    await nextTick()
    reactive(fixtures).fetching = true
    reactive(fixtures).places = [sample('first', 100, first)]
    await nextTick()
    reactive(fixtures).fetching = false
    await nextTick()
    expect(directionsControl().getAttribute('href')).toBe(walkingDirectionsUrl(first))
    // Reappearing later must not silently switch the current choice back.
    reactive(fixtures).places = [sample('first', 100, first), sample('second', 200, second)]
    await nextTick()
    expect(directionsControl().getAttribute('href')).toBe(walkingDirectionsUrl(first))
  })

  it('hands a fresh emergency destination to the native launcher', async () => {
    native.mockReturnValue(true)
    mount()
    directionsControl().click()
    await vi.waitFor(() => expect(openUrl).toHaveBeenCalledWith({ url: walkingDirectionsUrl(first) }))
    expect(loc.requireEmergencyPosition).toHaveBeenCalledOnce()
  })
})

describe('Emergency availability and result reliability', () => {
  it('warns that offline candidates are local and still enforces fresh GPS', async () => {
    const network = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
    try {
      mount()
      expect(root.textContent).toContain('Offline: this suggestion uses local sample data')
      expect(root.textContent).toContain('Walking directions may not load.')
      expect(directionsControl().getAttribute('href')).toBe(walkingDirectionsUrl(first))
      loc.requireEmergencyPosition.mockImplementationOnce(() => { throw new Error('GPS expired') })
      const click = new MouseEvent('click', { bubbles: true, cancelable: true })
      directionsControl().dispatchEvent(click)
      expect(click.defaultPrevented).toBe(true)
      expect(openUrl).not.toHaveBeenCalled()
      network.mockReturnValue(true)
      window.dispatchEvent(new Event('online'))
      await nextTick()
      expect(root.textContent).not.toContain('Offline: this suggestion')
    } finally {
      network.mockRestore()
    }
  })

  it('shows explicitly unknown fallback when every reported schedule is closed', () => {
    fixtures.places = [sample('closed', 100, first, { opensAt: '10:00', closesAt: '18:00' }),
      sample('unknown', 200, second, null)]
    mount()
    expect(root.textContent).toContain('Sample unknown')
    expect(root.textContent).toContain('Opening hours are unknown')
    expect(root.textContent).not.toContain('Suggested open CR')
    expect(directionsControl().getAttribute('href')).toBe(walkingDirectionsUrl(second))
  })

  it('excludes closed choices and offers refresh and Explore when nothing qualifies', () => {
    fixtures.places = [sample('closed', 100, first, { opensAt: '10:00', closesAt: '18:00' })]
    mount()
    expect(root.textContent).toContain('No suitable restroom options')
    expect(byText('Search again')).toBeDefined()
    expect(byText('Back to Explore')).toBeDefined()
    expect(directionsControl()).toBeNull()
  })

  it('blocks a previously displayed candidate that closes before the next clock update', async () => {
    fixtures.places = [sample('first', 100, first, { opensAt: '08:00', closesAt: '09:01' }),
      sample('unknown', 200, second, null)]
    mount()
    expect(root.textContent).toContain('Closes in ~1 min')
    expect(directionsControl().getAttribute('href')).toBe(walkingDirectionsUrl(first))
    vi.setSystemTime(new Date('2026-12-18T01:01:00Z'))
    const click = new MouseEvent('click', { bubbles: true, cancelable: true })
    directionsControl().dispatchEvent(click)
    expect(click.defaultPrevented).toBe(true)
    await nextTick()
    expect(root.textContent).toContain('This suggestion has changed')
    reactive(loc).clockMinute = Date.now()
    await nextTick()
    expect(root.textContent).toContain('Sample unknown')
    expect(directionsControl().getAttribute('href')).toBe(walkingDirectionsUrl(second))
  })

  it('keeps the chosen next candidate when the schedule clock advances and it remains eligible', async () => {
    mount()
    byText('Not this one, show next').click()
    await nextTick()
    expect(directionsControl().getAttribute('href')).toBe(walkingDirectionsUrl(second))
    vi.setSystemTime(new Date('2026-12-18T01:01:00Z'))
    reactive(loc).clockMinute = Date.now()
    await nextTick()
    expect(directionsControl().getAttribute('href')).toBe(walkingDirectionsUrl(second))
    expect(root.textContent).toContain('2 of 2')
  })

  it('rejects a valid GPS fix belonging to a different search origin at the moment of opening', () => {
    mount()
    loc.requireEmergencyPosition.mockReturnValueOnce({ lat: 14.6, lng: 121.0244 })
    const event = new MouseEvent('click', { bubbles: true, cancelable: true })
    directionsControl().dispatchEvent(event)
    expect(event.defaultPrevented).toBe(true)
    expect(loc.refresh).toHaveBeenCalledOnce()
  })

  it('shows reported closure in Details even when hours say open', () => {
    fixtures.detail = { ...sample('closed', 100, first), status: 'closed' }
    mount(true)
    expect(root.textContent).toContain('Reported closed')
    expect(root.textContent).not.toContain('Scheduled open')
  })
})
