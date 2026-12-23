<template>
  <ion-page>
    <ion-header>
      <ion-toolbar><ion-title>Add a CR</ion-title></ion-toolbar>
      <DemoNotice />
      <OfflineBanner />
    </ion-header>

    <ion-content class="ion-padding-bottom">
      <ion-card>
        <ion-card-content>
          <div class="loc">
            <ion-icon :icon="locationOutline" />
            <div class="grow">
              <strong>{{ confirmed ? 'Pin: confirmed map location' : 'Pin: your current location' }}</strong>
              <p class="muted" v-if="pin">{{ pin.lat.toFixed(5) }}, {{ pin.lng.toFixed(5) }}</p>
              <p class="muted" v-if="pinDistance !== null">{{ pinDistance }} m from reported GPS</p>
              <p v-if="settings.bypassProximity" class="muted" role="status">Development: proximity bypass is enabled.</p>
              <p class="muted" v-if="loc.fix">{{ loc.fix.isMock ? 'Mock location' : 'GPS accuracy: about ' + Math.ceil(loc.fix.accuracyM) + ' m' }}</p>
              <p class="muted" v-if="loc.contributionIssue" role="status">{{ loc.contributionIssue }}</p>
              <p class="muted" v-else-if="pinIssue" role="status">{{ pinIssue }}</p>
            </div>
            <ion-button size="small" fill="outline" :disabled="loc.loading" @click="loc.refresh()">Refresh GPS</ion-button>
          </div>

          <div class="pin-actions" v-if="!editing">
            <ion-button fill="outline" :disabled="!canOpen || mutation.isPending.value" @click="open()">
              {{ confirmed ? 'Change map pin' : 'Choose on map' }}
            </ion-button>
            <ion-button v-if="confirmed" fill="clear" :disabled="mutation.isPending.value" @click="useGps()">Use GPS location</ion-button>
          </div>

          <section v-if="editing" class="pin-picker" aria-label="Choose restroom location">
            <p>Tap the restroom location on the map, or move the map and choose its center. Confirm when the pin is correct.</p>
            <p class="muted">Choose a pin within {{ MAX_CONTRIBUTE_DISTANCE_M }} m of your reported GPS location.</p>
            <MapView v-if="loc.position && isMapCoordinate(loc.position)" ref="pickerMap" picking
              :center="loc.position" :location-status="mapLocationStatus" :places="[]"
              :radius-m="MAX_CONTRIBUTE_DISTANCE_M" :picked-position="draft"
              @pick="pick" @show-list="cancel()" />
            <p v-if="draft" class="pin-coordinates" aria-live="polite">
              Proposed pin: {{ draft.lat.toFixed(5) }}, {{ draft.lng.toFixed(5) }}
              <span v-if="draftDistance !== null"> · {{ draftDistance }} m from GPS</span>
            </p>
            <p v-if="draftIssue" class="pin-issue" role="status">{{ draftIssue }}</p>
            <div class="pin-actions">
              <ion-button fill="outline" :disabled="!pickerMap?.canPick" @click="pickerMap?.pickMapCenter()">Use map center</ion-button>
              <ion-button :disabled="!pickerMap?.canPick || !!draftIssue || !draft" @click="confirmMapPin()">Confirm pin</ion-button>
              <ion-button fill="clear" @click="cancel()">Cancel</ion-button>
              <ion-button fill="clear" @click="useGps()">Use GPS location</ion-button>
            </div>
          </section>
        </ion-card-content>
      </ion-card>

      <form @submit.prevent="onSubmit">
        <ion-list lines="full" inset>
          <ion-item>
            <ion-input v-model="name" label="Name" label-placement="stacked" placeholder="e.g. Plaza Mayor Mall, 2F CR" :error-text="errors.name" :class="{ 'ion-invalid ion-touched': errors.name }" />
          </ion-item>
          <ion-item>
            <ion-select v-model="type" label="Type" interface="action-sheet">
              <ion-select-option v-for="t in PLACE_TYPES" :key="t" :value="t">{{ PLACE_TYPE_LABEL[t] }}</ion-select-option>
            </ion-select>
          </ion-item>
          <ion-item>
            <ion-select v-model="access" label="Access" interface="action-sheet">
              <ion-select-option v-for="a in ACCESS_TYPES" :key="a" :value="a">{{ ACCESS_LABEL[a] }}</ion-select-option>
            </ion-select>
          </ion-item>
          <ion-item v-if="access === 'paid'">
            <ion-input
              type="number" inputmode="numeric" label="Price (₱)" label-placement="stacked" :value="price ?? ''"
              :error-text="errors.pricePhp" :class="{ 'ion-invalid ion-touched': errors.pricePhp }"
              @ionInput="price = $event.detail.value ? Number($event.detail.value) : undefined"
            />
          </ion-item>
          <ion-item>
            <ion-input v-model="locationHint" label="Where exactly? (optional)" label-placement="stacked" placeholder="2F near the food court" />
          </ion-item>
        </ion-list>

        <p class="section-title">What does it have?</p>
        <div class="pad"><FeatureChips :model-value="features ?? []" @update:model-value="features = $event" /></div>

        <!-- Duplicate check -->
        <div v-if="pin && normalizedName.length >= 3 && !duplicateReady" class="pad duplicate-status" role="status">
          <template v-if="duplicateError && debouncedName === normalizedName">
            <span>Could not check for duplicate restrooms.</span>
            <ion-button size="small" fill="outline" @click="retryDuplicates()">Retry check</ion-button>
          </template>
          <span v-else>Checking for duplicate restrooms near your selected pin…</span>
        </div>
        <ion-card v-if="duplicates.length" color="warning" class="dupes">
          <ion-card-content>
            <strong>Is it one of these?</strong>
            <ion-list lines="none" class="dupe-list">
              <ion-item v-for="d in duplicates" :key="d.id" button :router-link="`/place/${d.id}`" color="warning">
                <ion-label>{{ d.name }}<p>{{ Math.ceil(d.distanceM) }} m from selected pin</p></ion-label>
              </ion-item>
            </ion-list>
            <ion-checkbox v-model="notDuplicate" :disabled="!duplicateReady" label-placement="end">No, this is a new place</ion-checkbox>
          </ion-card-content>
        </ion-card>

        <div class="pad">
          <p class="muted small">Opening hours are unknown until a schedule is provided. Photos (entrance or signage only) will be added together with moderation. As a newcomer your place shows as "Unverified" until 2 other people confirm it.</p>
          <ion-button type="submit" expand="block" :disabled="!canSubmit">
            <ion-spinner v-if="mutation.isPending.value" name="dots" />
            <span v-else>Submit CR (+20 points)</span>
          </ion-button>
        </div>
      </form>
    </ion-content>
  </ion-page>
</template>

<script setup lang="ts">
import { isDeviceOnline } from '@/services/connectivity'
import DemoNotice from '@/components/DemoNotice.vue'
import OfflineBanner from '@/components/OfflineBanner.vue'
import {
  IonButton, IonCard, IonCardContent, IonCheckbox, IonContent, IonHeader, IonIcon, IonInput, IonItem, IonLabel,
  IonList, IonPage, IonSelect, IonSelectOption, IonSpinner, IonTitle, IonToolbar,
} from '@ionic/vue'
import { onIonViewWillEnter, onIonViewWillLeave, useIonRouter } from '@ionic/vue'
import { toTypedSchema } from '@vee-validate/zod'
import { useMutation, useQueryClient } from '@tanstack/vue-query'
import { locationOutline } from 'ionicons/icons'
import { useForm } from 'vee-validate'
import { computed, ref, watch } from 'vue'
import { z } from 'zod'
import FeatureChips from '@/components/FeatureChips.vue'
import MapView from '@/components/MapView.vue'
import { isMapCoordinate, type MapLocationStatus } from '@/config/map'
import { MAX_CONTRIBUTE_DISTANCE_M } from '@/constants/rules'
import { useContributionPin } from '@/composables/useContributionPin'
import { matchesDuplicateCheck, preparePlaceSubmission } from '@/services/contributionPin'
import { useDuplicateCheck } from '@/composables/queries'
import { useDebounced } from '@/composables/useDebounced'
import { useUpdateBlocker } from '@/composables/useUpdateGuard'
import { useAndroidPageBack } from '@/composables/useAndroidBack'
import { ACCESS_LABEL, PLACE_TYPE_LABEL } from '@/constants/labels'
import { placeRepo } from '@/repositories'
import { assertRepositoryOwner, requireRepositoryAccess } from '@/repositories/access'
import { AppError, errorMessage } from '@/services/errors'
import { useLocationStore } from '@/stores/location'
import { useSettingsStore } from '@/stores/settings'
import { ACCESS_TYPES, FEATURE_KEYS, PLACE_TYPES } from '@/types'
import { showToast } from '@/utils/toast'

const schema = z
  .object({
    name: z.string().trim().min(3, 'Please enter at least 3 characters').max(80, 'Too long'),
    type: z.enum(PLACE_TYPES),
    access: z.enum(ACCESS_TYPES),
    pricePhp: z.number().min(1, 'Enter a price').max(500, 'Too high').optional(),
    locationHint: z.string().max(120).optional(),
    features: z.array(z.enum(FEATURE_KEYS)),
  })
  .refine((v) => v.access !== 'paid' || v.pricePhp !== undefined, { message: 'Enter the price', path: ['pricePhp'] })

const { errors, defineField, handleSubmit, resetForm, meta } = useForm({
  validationSchema: toTypedSchema(schema),
  initialValues: { name: '', type: 'public', access: 'free', features: [] },
})
const [name] = defineField('name')
const [type] = defineField('type')
const [access] = defineField('access')
const [price] = defineField('pricePhp')
const [locationHint] = defineField('locationHint')
const [features] = defineField('features')

const loc = useLocationStore()
const settings = useSettingsStore()
const pickerMap = ref<InstanceType<typeof MapView> | null>(null)
const mapLocationStatus = computed<MapLocationStatus>(() =>
  loc.fix?.isMock ? 'mock' : loc.contributionIssue ? 'uncertain' : 'reported',
)
const { confirmed, draft, editing, pin, pinIssue, draftIssue, pinDistance, draftDistance, canOpen,
  open, pick, cancel, confirm, useGps } = useContributionPin(
  computed(() => loc.position),
  computed(() => loc.contributionIssue),
  computed(() => settings.bypassProximity),
)
function confirmMapPin() {
  if (pickerMap.value?.canPick && isDeviceOnline()) confirm()
}
onIonViewWillEnter(() => loc.refresh(false))
onIonViewWillLeave(cancel)
const qc = useQueryClient()
const router = useIonRouter()

const notDuplicate = ref(false)
const normalizedName = computed(() => name.value?.trim() ?? '')
const debouncedName = useDebounced(normalizedName, 400)
const { data: duplicateData, isFetching: checkingDuplicates, isSuccess: duplicateSuccess,
  isError: duplicateError, refetch: retryDuplicates } = useDuplicateCheck(debouncedName, pin)

// A response and its acknowledgement must belong to the exact current name and pin.
const matched = computed(() => matchesDuplicateCheck(duplicateData.value, pin.value, normalizedName.value))
const duplicates = computed(() => matched.value ? duplicateData.value?.places ?? [] : [])
const duplicateReady = computed(() => debouncedName.value === normalizedName.value &&
  matched.value && duplicateSuccess.value && !checkingDuplicates.value)
watch([normalizedName, () => pin.value?.lat, () => pin.value?.lng, duplicateData], () => {
  notDuplicate.value = false
}, { flush: 'sync' })
const needsDupeAnswer = computed(() => duplicates.value.length > 0 && !notDuplicate.value)
const canSubmit = computed(() => meta.value.valid && !editing.value && !pinIssue.value &&
  duplicateReady.value && !needsDupeAnswer.value && !mutation.isPending.value)

const mutation = useMutation({
  mutationFn: ({ values: v, owner }: { values: z.infer<typeof schema>; owner: string | undefined }) => {
    assertRepositoryOwner(owner)
    // Recheck the real clock/GPS and proximity at the write boundary; never pass
    // the selected restroom coordinates as the user's physical GPS position.
    const userPosition = loc.requireContributionPosition()
    if (editing.value) throw new AppError('INVALID_LOCATION')
    const { input, userLocation } = preparePlaceSubmission(
      v, userPosition, pin.value, duplicateData.value, duplicateReady.value,
      notDuplicate.value, settings.bypassProximity,
    )
    return placeRepo.create(input, userLocation)
  },
  onSuccess: async (place) => {
    await Promise.all([qc.invalidateQueries({ queryKey: ['places'] }), qc.invalidateQueries({ queryKey: ['me'] })])
    resetForm()
    useGps()
    notDuplicate.value = false
    showToast("Thanks, you're a Tae Hero! 🚽 +20 points", 'success')
    router.push(`/place/${place.id}`)
  },
  onError: (e) => showToast(errorMessage(e), 'danger'),
})

// Back closes an unconfirmed pin picker first, without losing the form.
useAndroidPageBack('/tabs/add', () => {
  if (mutation.isPending.value) return true
  if (!editing.value) return false
  cancel()
  return true
})

// Ionic retains tab drafts; protect changed form fields and confirmed/draft
// pins until submission, clearing the draft or component destruction.
useUpdateBlocker(() => meta.value.dirty || !!confirmed.value || editing.value ||
  notDuplicate.value || mutation.isPending.value)

const onSubmit = handleSubmit((values) => {
  if (canSubmit.value) mutation.mutate({ values, owner: requireRepositoryAccess() })
})
</script>

<style scoped>
.loc { display: flex; align-items: center; gap: 12px; }
.loc ion-icon { font-size: 1.6rem; color: var(--ion-color-primary); }
.grow { flex: 1; min-width: 0; overflow-wrap: anywhere; }
.loc { flex-wrap: wrap; }
.grow p { margin: 2px 0 0; font-size: 0.8rem; }
.pad { padding: 0 16px; }
.small { font-size: 0.8rem; }
.pin-picker { margin-top: 14px; }
.pin-picker p { margin: 0 0 8px; overflow-wrap: anywhere; }
.pin-picker .pin-coordinates { margin: 8px 0; font-size: 0.8rem; }
.pin-picker .pin-issue { color: var(--ion-color-danger-shade); font-size: 0.85rem; }
.pin-actions { display: flex; flex-wrap: wrap; gap: 4px; margin-top: 8px; align-items: center; }
.pin-actions ion-button, .loc ion-button, .duplicate-status ion-button { min-height: 44px; margin: 0; }
.duplicate-status { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; font-size: 0.85rem; }
.dupes { margin: 12px 16px; }
.dupe-list { background: transparent; }
</style>
