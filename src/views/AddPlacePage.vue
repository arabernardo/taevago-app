<template>
  <ion-page>
    <ion-header>
      <ion-toolbar><ion-title>Add a CR</ion-title></ion-toolbar>
      <DemoNotice />
    </ion-header>

    <ion-content class="ion-padding-bottom">
      <ion-card>
        <ion-card-content class="loc">
          <ion-icon :icon="locationOutline" />
          <div class="grow">
            <strong>Pin: your current location</strong>
            <p class="muted" v-if="loc.position">{{ loc.position.lat.toFixed(5) }}, {{ loc.position.lng.toFixed(5) }}</p>
            <p class="muted" v-if="loc.fix">{{ loc.fix.isMock ? 'Mock location' : 'Accuracy: about ' + Math.ceil(loc.fix.accuracyM) + ' m' }}</p>
            <p class="muted" v-if="loc.contributionIssue">{{ loc.contributionIssue }}</p>
          </div>
          <ion-button size="small" fill="outline" :disabled="loc.loading" @click="loc.refresh()">Refresh</ion-button>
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
        <ion-card v-if="duplicates?.length" color="warning" class="dupes">
          <ion-card-content>
            <strong>Is it one of these?</strong>
            <ion-list lines="none" class="dupe-list">
              <ion-item v-for="d in duplicates" :key="d.id" button :router-link="`/place/${d.id}`" color="warning">
                <ion-label>{{ d.name }}<p>{{ formatDistance(d.distanceM) }} from you</p></ion-label>
              </ion-item>
            </ion-list>
            <ion-checkbox v-model="notDuplicate" label-placement="end">No, this is a new place</ion-checkbox>
          </ion-card-content>
        </ion-card>

        <div class="pad">
          <p class="muted small">Photos (entrance or signage only) will be added together with moderation. As a newcomer your place shows as "Unverified" until 2 other people confirm it.</p>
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
import DemoNotice from '@/components/DemoNotice.vue'
import {
  IonButton, IonCard, IonCardContent, IonCheckbox, IonContent, IonHeader, IonIcon, IonInput, IonItem, IonLabel,
  IonList, IonPage, IonSelect, IonSelectOption, IonSpinner, IonTitle, IonToolbar,
} from '@ionic/vue'
import { onIonViewWillEnter, useIonRouter } from '@ionic/vue'
import { toTypedSchema } from '@vee-validate/zod'
import { useMutation, useQueryClient } from '@tanstack/vue-query'
import { locationOutline } from 'ionicons/icons'
import { useForm } from 'vee-validate'
import { computed, ref, watch } from 'vue'
import { z } from 'zod'
import FeatureChips from '@/components/FeatureChips.vue'
import { useDuplicateCheck } from '@/composables/queries'
import { useDebounced } from '@/composables/useDebounced'
import { ACCESS_LABEL, PLACE_TYPE_LABEL } from '@/constants/labels'
import { placeRepo } from '@/repositories'
import { errorMessage } from '@/services/errors'
import { formatDistance } from '@/services/geo'
import { useLocationStore } from '@/stores/location'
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
onIonViewWillEnter(() => loc.refresh())
const qc = useQueryClient()
const router = useIonRouter()

const notDuplicate = ref(false)
// A duplicate answer belongs to the name and pin the user actually reviewed.
watch(() => [name.value, loc.position?.lat, loc.position?.lng], () => { notDuplicate.value = false })
const debouncedName = useDebounced(name as unknown as ReturnType<typeof ref<string>>, 400)
const { data: duplicates } = useDuplicateCheck(debouncedName as never)
const needsDupeAnswer = computed(() => !!duplicates.value?.length && !notDuplicate.value)
const canSubmit = computed(() => meta.value.valid && !loc.contributionIssue && !needsDupeAnswer.value && !mutation.isPending.value)

const mutation = useMutation({
  mutationFn: (v: z.infer<typeof schema>) => {
    // Use the validated pin shown in the form; never silently move it on submission.
    const position = loc.requireContributionPosition()
    return placeRepo.create({ ...v, features: v.features, location: position, notDuplicate: notDuplicate.value }, position)
  },
  onSuccess: async (place) => {
    await Promise.all([qc.invalidateQueries({ queryKey: ['places'] }), qc.invalidateQueries({ queryKey: ['me'] })])
    resetForm()
    notDuplicate.value = false
    showToast("Thanks, you're a Tae Hero! 🚽 +20 points", 'success')
    router.push(`/place/${place.id}`)
  },
  onError: (e) => showToast(errorMessage(e), 'danger'),
})

const onSubmit = handleSubmit((values) => {
  if (canSubmit.value) mutation.mutate(values)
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
.dupes { margin: 12px 16px; }
.dupe-list { background: transparent; }
</style>
