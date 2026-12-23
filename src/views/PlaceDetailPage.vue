<template>
  <ion-page>
    <ion-header>
      <ion-toolbar>
        <ion-buttons slot="start"><ion-back-button default-href="/tabs/explore" /></ion-buttons>
        <ion-title>{{ place?.name ?? 'Place' }}</ion-title>
      </ion-toolbar>
      <DemoNotice />
      <OfflineBanner />
    </ion-header>

    <ion-content>
      <div v-if="isLoading" class="empty-state"><ion-spinner name="crescent" /></div>
      <div v-else-if="isError || !place" class="empty-state">
        <span class="big">🤷</span>
        <p>We could not find that place.</p>
      </div>

      <template v-else>
        <div class="hero">
          <h1>{{ place.name }}</h1>
          <p class="muted">{{ PLACE_TYPE_LABEL[place.type] }}<template v-if="distanceM !== null"> · {{ formatDistance(distanceM) }} straight-line</template><template v-else> · Distance unavailable</template></p>
          <div class="score-row">
            <template v-if="hasEnoughRatings(place.ratingCount)">
              <StarRating :model-value="place.score" readonly :size="22" />
              <strong>{{ place.score.toFixed(1) }}</strong>
              <span class="muted">({{ place.ratingCount }} ratings)</span>
            </template>
            <span v-else class="muted">Not enough ratings yet. Be the first to rate it!</span>
          </div>
          <div class="badges">
            <ion-badge :color="availabilityColor(availability)">{{ availabilityLabel(availability) }}</ion-badge>
            <ion-badge color="tertiary">{{ accessText }}</ion-badge>
            <ion-badge v-if="place.status === 'pending'" color="warning">Unverified</ion-badge>
          </div>
          <p class="availability-note">Reported hours are not live availability. Check access before going.</p>
        </div>

        <ion-card v-if="place.status === 'pending'" color="warning" class="notice">
          <ion-card-content>
            Unverified place. It needs {{ place.confirmationsNeeded }} more confirmation{{ place.confirmationsNeeded === 1 ? '' : 's' }} from different people before it goes live.
          </ion-card-content>
        </ion-card>

        <ion-list inset lines="full">
          <ion-item><ion-icon slot="start" :icon="timeOutline" /><ion-label>{{ formatHours(place.hours, scheduleNow) }}</ion-label></ion-item>
          <ion-item v-if="place.locationHint"><ion-icon slot="start" :icon="locationOutline" /><ion-label class="ion-text-wrap">{{ place.locationHint }}</ion-label></ion-item>
          <ion-item><ion-icon slot="start" :icon="checkmarkDoneOutline" /><ion-label>{{ confirmationLabel(place, scheduleNow) }}</ion-label></ion-item>
        </ion-list>

        <p class="section-title">What reviewers say</p>
        <ion-list inset lines="full">
          <ion-item v-for="f in FEATURE_KEYS" :key="f">
            <span slot="start" class="emoji">{{ FEATURE_LABEL[f].emoji }}</span>
            <ion-label>{{ FEATURE_LABEL[f].label }}</ion-label>
            <span slot="end" class="verdict" :class="featureVerdict(place.features[f])">{{ verdictText(place.features[f]) }}</span>
          </ion-item>
        </ion-list>

        <div class="actions">
          <WalkingDirectionsButton :destination="place.location" />
          <ion-button expand="block" color="secondary" @click="rateOpen = true"><ion-icon slot="start" :icon="starOutline" />Rate this CR</ion-button>
        </div>

        <ion-card class="confirm">
          <ion-card-content>
            <strong>Still here?</strong>
            <LocationNotice :message="loc.contributionIssue" />
            <div class="confirm-btns">
              <ion-button size="small" fill="outline" :disabled="!!loc.contributionIssue || confirm.isPending.value" @click="confirm.mutate({ id: props.id, owner: requireRepositoryAccess() })">👍 Yes, still here</ion-button>
              <ion-button size="small" fill="outline" color="danger" @click="openReport('closed')">🚫 It's closed</ion-button>
            </div>
          </ion-card-content>
        </ion-card>

        <p class="section-title">Reviews ({{ reviews?.length ?? 0 }})</p>
        <ion-list v-if="reviews?.length" inset lines="full">
          <ion-item v-for="r in reviews" :key="r.id">
            <ion-label class="ion-text-wrap">
              <h3>{{ r.userName }} <StarRating :model-value="r.stars" readonly :size="14" /></h3>
              <p v-if="r.comment">{{ r.comment }}</p>
              <p class="muted">{{ timeAgo(r.createdAt) }} · {{ voteSummary(r.featureVotes) }}</p>
            </ion-label>
          </ion-item>
        </ion-list>
        <p v-else class="muted ion-padding">No reviews yet.</p>

        <div class="ion-text-center ion-padding">
          <ion-button fill="clear" color="medium" size="small" @click="openReport()"><ion-icon slot="start" :icon="flagOutline" />Report a problem</ion-button>
        </div>
      </template>
    </ion-content>

    <template v-if="place">
      <RateModal :open="rateOpen" :place="place" @close="rateOpen = false" />
      <ReportModal :open="reportOpen" :place-id="place.id" :initial-reason="reportReason" @close="reportOpen = false" />
    </template>
  </ion-page>
</template>

<script setup lang="ts">
import DemoNotice from '@/components/DemoNotice.vue'
import OfflineBanner from '@/components/OfflineBanner.vue'
import {
  IonBackButton, IonBadge, IonButton, IonButtons, IonCard, IonCardContent, IonContent, IonHeader, IonIcon,
  IonItem, IonLabel, IonList, IonPage, IonSpinner, IonTitle, IonToolbar, onIonViewWillEnter,
} from '@ionic/vue'
import { useMutation, useQueryClient } from '@tanstack/vue-query'
import { checkmarkDoneOutline, flagOutline, locationOutline, starOutline, timeOutline } from 'ionicons/icons'
import { computed, ref } from 'vue'
import RateModal from '@/components/RateModal.vue'
import LocationNotice from '@/components/LocationNotice.vue'
import ReportModal from '@/components/ReportModal.vue'
import StarRating from '@/components/StarRating.vue'
import WalkingDirectionsButton from '@/components/WalkingDirectionsButton.vue'
import { usePlace, useReviews } from '@/composables/queries'
import { ACCESS_LABEL, FEATURE_LABEL, PLACE_TYPE_LABEL } from '@/constants/labels'
import { placeRepo } from '@/repositories'
import { assertRepositoryOwner, requireRepositoryAccess } from '@/repositories/access'
import { errorMessage } from '@/services/errors'
import { formatDistance, haversineM, isGeographicCoordinate } from '@/services/geo'
import { featureVerdict, hasEnoughRatings } from '@/services/scoring'
import { availabilityAt, availabilityColor, availabilityLabel, confirmationLabel, formatHours, timeAgo } from '@/services/time'
import { useLocationStore } from '@/stores/location'
import { FEATURE_KEYS, type Availability, type FeatureKey, type FeatureStat, type ReportReason } from '@/types'
import { showToast } from '@/utils/toast'

const props = defineProps<{ id: string }>()
const idRef = computed(() => props.id)
const loc = useLocationStore()
onIonViewWillEnter(() => loc.ensure())
const qc = useQueryClient()
const { data: place, isLoading, isError } = usePlace(idRef)
const { data: reviews } = useReviews(idRef)
const scheduleNow = computed(() => {
  void loc.clockMinute
  return new Date()
})
const availability = computed<Availability>(() => place.value ? availabilityAt(place.value, scheduleNow.value) : { state: 'unknown' })
const distanceM = computed(() => place.value && isGeographicCoordinate(place.value.location) && loc.position && !loc.emergencyIssue
  ? Math.round(haversineM(loc.position, place.value.location)) : null)

const rateOpen = ref(false)
const reportOpen = ref(false)
const reportReason = ref<ReportReason | undefined>()

const accessText = computed(() =>
  place.value?.access === 'paid' && place.value.pricePhp ? `Paid ₱${place.value.pricePhp}` : place.value ? ACCESS_LABEL[place.value.access] : '',
)

function verdictText(s?: FeatureStat) {
  const v = featureVerdict(s)
  if (v === 'unknown' || !s) return 'No data yet'
  const label = v === 'yes' ? '✅ Yes' : v === 'no' ? '❌ No' : '❓ Mixed'
  return `${label} · ${s.yes} of ${s.total}`
}
function voteSummary(votes: Partial<Record<FeatureKey, boolean>>) {
  const yes = (Object.entries(votes) as [FeatureKey, boolean][]).filter(([, v]) => v).map(([k]) => FEATURE_LABEL[k].emoji)
  return yes.length ? yes.join(' ') : 'no tags'
}
function openReport(reason?: ReportReason) {
  reportReason.value = reason
  reportOpen.value = true
}

const confirm = useMutation({
  mutationFn: async ({ id, owner }: { id: string; owner: string | undefined }) => {
    assertRepositoryOwner(owner)
    await loc.refresh()
    assertRepositoryOwner(owner)
    return placeRepo.confirm(id, loc.requireContributionPosition())
  },
  onSuccess: async () => {
    await Promise.all([qc.invalidateQueries({ queryKey: ['places'] }), qc.invalidateQueries({ queryKey: ['me'] })])
    showToast('Thanks for confirming! +3 points', 'success')
  },
  onError: (e) => showToast(errorMessage(e), 'danger'),
})
</script>

<style scoped>
.hero { padding: 16px 16px 4px; }
h1 { margin: 0 0 4px; font-size: 1.4rem; }
.score-row { display: flex; align-items: center; gap: 8px; margin: 10px 0; }
.availability-note { margin: 8px 0 0; font-size: 0.8rem; color: var(--ion-color-medium-shade); }
.badges ion-badge { white-space: normal; }
.badges { display: flex; flex-wrap: wrap; gap: 6px; }
.notice { margin: 12px 16px 0; }
.emoji { font-size: 1.2rem; }
.verdict { font-size: 0.8rem; color: var(--ion-color-medium); }
.verdict.yes { color: var(--ion-color-success-shade); }
.verdict.no { color: var(--ion-color-danger); }
.actions { padding: 8px 16px 0; }
.confirm-btns { display: flex; gap: 8px; flex-wrap: wrap; margin-top: 8px; }
h3 { display: flex; align-items: center; gap: 8px; }
</style>
