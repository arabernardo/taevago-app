import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createApp, nextTick, reactive, ref, type App } from 'vue'
import type { PlaceView } from '@/types'
import ExplorePage from './ExplorePage.vue'

const places = ref<PlaceView[]>([])
const filters = reactive({ radiusM: 1000, activeCount: 1, reset: vi.fn() })
vi.mock('@/composables/queries', () => ({ useNearbyPlaces: () => ({ data: places, isLoading: ref(false), isError: ref(false), refetch: vi.fn() }) }))
vi.mock('@/stores/filters', () => ({ useFiltersStore: () => filters }))
vi.mock('@/stores/location', () => ({ useLocationStore: () => ({ position: { lat: 14, lng: 121 }, loading: false, fix: null }) }))
vi.mock('@/config/environment', () => ({ appEnvironment: { dataSource: 'mock' } }))
vi.mock('@/components/DemoNotice.vue', () => ({ default: { render: () => null } }))
vi.mock('@/components/OfflineBanner.vue', () => ({ default: { render: () => null } }))
vi.mock('@/components/LocationNotice.vue', () => ({ default: { render: () => null } }))
vi.mock('@/components/FilterSheet.vue', () => ({ default: { render: () => null } }))
vi.mock('@/components/PlaceCard.vue', () => ({ default: { render: () => null } }))
vi.mock('@/components/MapView.vue', async () => {
  const { defineComponent, h } = await import('vue')
  return { default: defineComponent({ emits: ['show-list', 'select'], setup(_, { emit }) { return () => h('div', { class: 'test-map' }, [h('button', { onClick: () => emit('show-list') }, 'Use list'), h('button', { onClick: () => emit('select', 'a') }, 'Select place')]) } }) }
})
vi.mock('@ionic/vue', async () => {
  const { defineComponent, h } = await import('vue')
  const wrapper = defineComponent({ setup(_, { slots }) { return () => h('div', slots.default?.()) } })
  const button = defineComponent({ setup(_, { slots }) { return () => h('button', slots.default?.()) } })
  return { ...Object.fromEntries(['IonBadge', 'IonButtons', 'IonContent', 'IonFooter', 'IonHeader', 'IonIcon', 'IonLabel', 'IonPage', 'IonRefresher', 'IonRefresherContent', 'IonSegment', 'IonSegmentButton', 'IonSpinner', 'IonTitle', 'IonToolbar'].map(name => [name, wrapper])), IonButton: button, onIonViewDidEnter: () => {} }
})
let app: App
let root: HTMLElement
function button(label: string) { return [...root.querySelectorAll('button')].find(el => el.textContent?.trim() === label)! }
beforeEach(() => {
  localStorage.removeItem('taevago.exploreView')
  places.value = []
  filters.reset.mockClear()
  root = document.createElement('div'); document.body.append(root)
  app = createApp(ExplorePage); app.mount(root)
})
afterEach(() => { app.unmount(); root.remove(); localStorage.removeItem('taevago.exploreView') })
describe('Explore empty results', () => {
  it('keeps the empty notice and actions inside the expanding map layout', async () => {
    expect(root.querySelector('.map-layout > .test-map')).not.toBeNull()
    expect(root.querySelector('.map-layout > .map-no-results')?.textContent).toContain('No sample CRs found')
    expect(root.querySelector('.map-empty')).toBeNull()
    expect(root.querySelector('.empty-state')).toBeNull()
    button('Clear filters').click()
    expect(filters.reset).toHaveBeenCalledOnce()
    expect(button('Add one').getAttribute('router-link')).toBe('/tabs/add')
    expect(root.querySelector('.emergency')).not.toBeNull()
  })
  it('keeps the usual empty state in list view', async () => {
    button('Use list').click(); await nextTick()
    expect(root.querySelector('.map-layout')).toBeNull()
    expect(root.querySelector('.empty-state')?.textContent).toContain('No sample CRs found')
  })
  it('replaces the compact notice with selected-place content when results return', async () => {
    places.value = [{ id: 'a' } as PlaceView]; await nextTick()
    expect(root.querySelector('.map-no-results')).toBeNull()
    button('Select place').click(); await nextTick()
    expect(root.querySelector('.selected-place')).not.toBeNull()
    places.value = []; await nextTick(); await nextTick()
    expect(root.querySelector('.selected-place')).toBeNull()
    expect(root.querySelector('.map-no-results')).not.toBeNull()
  })
})
