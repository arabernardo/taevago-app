import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { computed, createApp, h, nextTick, reactive, ref, shallowRef, type App } from 'vue'
import type { MapLocationStatus } from '@/config/map'
import type { ClusterChoice } from '@/composables/restroomMarkers'
import { useMap } from '@/composables/useMap'
import MapView from './MapView.vue'

vi.mock('@/composables/useMap', () => ({ useMap: vi.fn() }))
vi.mock('@ionic/vue', async () => {
  const { defineComponent, h } = await import('vue')
  return {
    IonButton: defineComponent({ setup(_, { slots }) { return () => h('button', slots.default?.()) } }),
    IonIcon: defineComponent({ setup() { return () => h('span') } }),
    IonSpinner: defineComponent({ setup() { return () => h('span') } }),
  }
})

let app: App | undefined
let root: HTMLElement
beforeEach(() => {
  root = document.createElement('div')
  document.body.append(root)
})
afterEach(() => {
  app?.unmount()
  app = undefined
  root.remove()
  vi.clearAllMocks()
})

function mount(initialStatus: 'loading' | 'ready' | 'error' = 'ready', picking = false) {
  const status = ref(initialStatus)
  const warning = ref<string | null>(null)
  const offline = ref(false)
  const slow = ref(false)
  const retry = vi.fn(async () => {})
  const recenter = vi.fn()
  const showList = vi.fn()
  const props = reactive({ center: { lat: 14.55, lng: 121.02 }, places: [], radiusM: 1000,
    locationStatus: 'reported' as MapLocationStatus, picking })
  vi.mocked(useMap).mockReturnValue({
    status, warning: computed(() => warning.value), offline, slow, canPick: computed(() => true), error: ref('Map unavailable'), clusterChoice: shallowRef<ClusterChoice | null>(null),
    recenter, pickMapCenter: vi.fn(), resize: vi.fn(), retry, closeCluster: vi.fn(), choosePlace: vi.fn(),
  })
  app = createApp({ setup: () => () => h(MapView, { ...props, onShowList: showList }) })
  app.mount(root)
  return { status, warning, offline, slow, retry, props, recenter, showList }
}

describe('Search area and recenter UI', () => {
  it('updates radius and GPS labels, retains recenter with a warning, and invokes the camera action on tap', async () => {
    const { props, warning, recenter } = mount()
    const button = root.querySelector<HTMLButtonElement>('button[aria-label="Recenter map on reported location"]')!
    expect(button).not.toBeNull()
    expect(root.textContent).toContain('1.0 km search radius')
    expect(root.textContent).toContain('Reported location')
    button.click()
    expect(recenter).toHaveBeenCalledOnce()
    props.radiusM = 300
    props.locationStatus = 'mock'
    warning.value = 'Some map details may be unavailable.'
    await nextTick()
    expect(root.textContent).toContain('300 m search radius')
    expect(root.textContent).toContain('Mock location')
    expect(root.querySelector('[role="status"]')?.textContent).toContain('Some map details')
    expect(root.querySelector('.map-recenter')).toBe(button)
    props.locationStatus = 'uncertain'
    await nextTick()
    expect(root.textContent).toContain('check GPS')
  })

  it('labels the contribution radius and provides a picker-specific cancel fallback', async () => {
    const { status, showList } = mount('ready', true)
    expect(root.querySelector('[aria-label="Choose restroom location"]')).not.toBeNull()
    expect(root.textContent).toContain('contribution radius')
    status.value = 'error'
    await nextTick()
    const cancel = [...root.querySelectorAll('button')].find(button => button.textContent?.includes('Cancel map picker'))
    expect(cancel).toBeDefined()
    cancel!.click()
    expect(showList).toHaveBeenCalledOnce()
  })

  it('offers retry and list actions for partial failures, disabling retry while offline', async () => {
    const { warning, offline, retry, showList } = mount()
    warning.value = 'Some street details are missing.'
    await nextTick()
    const button = (label: string) => [...root.querySelectorAll('button')].find(b => b.textContent?.trim() === label)!
    button('Retry map').click()
    expect(retry).toHaveBeenCalledOnce()
    offline.value = true
    await nextTick()
    expect(button('Retry map').disabled).toBe(true)
    button('Use list view').click()
    expect(showList).toHaveBeenCalledOnce()
    offline.value = false
    await nextTick()
    expect(button('Retry map').disabled).toBe(false)
  })

  it('communicates slow loading while keeping the fallback button available', async () => {
    const { slow, showList } = mount('loading')
    slow.value = true
    await nextTick()
    expect(root.textContent).toContain('taking longer than usual')
    const list = [...root.querySelectorAll('button')].find(b => b.textContent?.trim() === 'Use list view')!
    list.click()
    expect(showList).toHaveBeenCalledOnce()
  })

  it('hides the recenter control when loading or failed and preserves list fallback', async () => {
    const { status, showList } = mount('loading')
    expect(root.querySelector('.map-recenter')).toBeNull()
    status.value = 'error'
    await nextTick()
    expect(root.querySelector('.map-recenter')).toBeNull()
    const list = [...root.querySelectorAll('button')].find(button => button.textContent?.includes('Use list view'))
    expect(list).toBeDefined()
    list!.click()
    expect(showList).toHaveBeenCalledOnce()
  })
})
