import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createApp, nextTick, type App } from 'vue'
import { createPinia, disposePinia, type Pinia } from 'pinia'
import { QueryClient, VueQueryPlugin } from '@tanstack/vue-query'
import { placeRepo } from '@/repositories'
import { useLocationStore } from '@/stores/location'
import { useSettingsStore } from '@/stores/settings'
import type { PlaceView } from '@/types'
import AddPlacePage from './AddPlacePage.vue'
import { hasUpdateBlockers } from '@/composables/useUpdateGuard'

const { gps, navigate, toast, mapReady } = vi.hoisted(() => ({
  gps: vi.fn(), navigate: vi.fn(), toast: vi.fn(), mapReady: { set: (_value: boolean) => {} },
}))
vi.mock('@capacitor/geolocation', () => ({ Geolocation: { getCurrentPosition: gps } }))
vi.mock('@/utils/toast', () => ({ showToast: toast }))
vi.mock('@/components/DemoNotice.vue', () => ({ default: { render: () => null } }))
vi.mock('@/components/FeatureChips.vue', () => ({ default: { render: () => null } }))
vi.mock('@/components/MapView.vue', async () => {
  const { defineComponent, h, ref, computed } = await import('vue')
  return { default: defineComponent({
    emits: ['pick'], setup(_, { emit, expose }) {
      const ready = ref(true)
      mapReady.set = value => { ready.value = value }
      const pickMapCenter = () => emit('pick', { lat: 14.555, lng: 121.0244 })
      expose({ status: ref('ready'), canPick: computed(() => ready.value), pickMapCenter })
      return () => h('button', { type: 'button', onClick: pickMapCenter }, 'Test map tap')
    },
  }) }
})
vi.mock('@ionic/vue', async () => {
  const { defineComponent, h } = await import('vue')
  const wrapper = defineComponent({ setup(_, { slots }) { return () => h('div', slots.default?.()) } })
  const button = defineComponent({
    props: { type: { type: String, default: 'button' } },
    setup(props, { slots }) { return () => h('button', { type: props.type as 'button' | 'submit' }, slots.default?.()) },
  })
  const input = defineComponent({
    props: { modelValue: [String, Number], label: String },
    emits: ['update:modelValue'],
    setup(props, { emit }) {
      return () => h('input', { value: props.modelValue, 'aria-label': props.label,
        onInput: (event: Event) => emit('update:modelValue', (event.target as HTMLInputElement).value) })
    },
  })
  return {
    IonButton: button, IonInput: input, IonCard: wrapper, IonCardContent: wrapper, IonCheckbox: wrapper,
    IonContent: wrapper, IonHeader: wrapper, IonIcon: wrapper, IonItem: wrapper, IonLabel: wrapper,
    IonList: wrapper, IonPage: wrapper, IonSelect: wrapper, IonSelectOption: wrapper, IonSpinner: wrapper,
    IonTitle: wrapper, IonToolbar: wrapper,
    onIonViewWillEnter: () => {}, onIonViewWillLeave: () => {}, useIonRouter: () => ({ push: navigate }),
  }
})

let root: HTMLElement
let app: App
let pinia: Pinia
let client: QueryClient
const position = { lat: 14.5547, lng: 121.0244 }
const target = { lat: 14.555, lng: 121.0244 }
function button(text: string) {
  const element = [...root.querySelectorAll('button')].find(el => el.textContent?.trim() === text)
  if (!element) throw Error('Button not found: ' + text)
  return element
}
beforeEach(() => {
  localStorage.clear()
  gps.mockReset().mockImplementation(async () => ({
    coords: { latitude: position.lat, longitude: position.lng, accuracy: 12 }, timestamp: Date.now(),
  }))
  pinia = createPinia()
  client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } })
  root = document.createElement('div')
  document.body.append(root)
  app = createApp(AddPlacePage)
  app.use(pinia)
  app.use(VueQueryPlugin, { queryClient: client })
  app.mount(root)
})
afterEach(() => {
  app.unmount()
  client.clear()
  disposePinia(pinia)
  root.remove()
  vi.restoreAllMocks()
  vi.clearAllMocks()
})

describe('Add CR confirmed pin submission', () => {
  it('disables confirmation until street details recover; GPS fallback retains the form', async () => {
    useSettingsStore().useMockLocation = false
    await useLocationStore().refresh()
    await nextTick()
    const name = root.querySelector<HTMLInputElement>('input[aria-label="Name"]')!
    name.value = 'Keep this draft'
    name.dispatchEvent(new Event('input', { bubbles: true }))
    expect(hasUpdateBlockers.value).toBe(true)
    button('Choose on map').click()
    await nextTick()
    button('Test map tap').click()
    await nextTick()
    mapReady.set(false)
    await nextTick()
    expect(button('Confirm pin').disabled).toBe(true)
    expect(button('Use map center').disabled).toBe(true)
    expect(root.textContent).toContain('Proposed pin: 14.55500')
    button('Use GPS location').click()
    await nextTick()
    expect(root.textContent).toContain('Pin: your current location')
    expect(name.value).toBe('Keep this draft')
    expect(hasUpdateBlockers.value).toBe(true)
  })

  it('keeps the form draft and submits the confirmed pin with the actual GPS position', async () => {
    useSettingsStore().useMockLocation = false
    useSettingsStore().bypassProximity = false
    await useLocationStore().refresh()
    await nextTick()
    const read = vi.spyOn(placeRepo, 'findPossibleDuplicates').mockResolvedValue([])
    const create = vi.spyOn(placeRepo, 'create').mockResolvedValue({ id: 'created' } as PlaceView)
    const name = root.querySelector<HTMLInputElement>('input[aria-label="Name"]')!
    name.value = 'Mapped restroom'
    name.dispatchEvent(new Event('input', { bubbles: true }))
    await vi.waitFor(() => expect(button('Submit CR (+20 points)').disabled).toBe(false))
    expect(read).toHaveBeenLastCalledWith(position, 'Mapped restroom')

    button('Choose on map').click()
    await nextTick()
    button('Test map tap').click()
    await nextTick()
    expect(button('Submit CR (+20 points)').disabled).toBe(true)
    expect(root.textContent).toContain('Proposed pin: 14.55500')
    button('Confirm pin').click()
    await nextTick()
    expect(root.textContent).toContain('Pin: confirmed map location')
    expect(name.value).toBe('Mapped restroom')
    await vi.waitFor(() => expect(button('Submit CR (+20 points)').disabled).toBe(false))
    expect(read).toHaveBeenLastCalledWith(target, 'Mapped restroom')
    root.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
    await vi.waitFor(() => expect(create).toHaveBeenCalledOnce())
    expect(create).toHaveBeenCalledWith(expect.objectContaining({
      name: 'Mapped restroom', location: target, notDuplicate: false,
    }), position)
  })
})
