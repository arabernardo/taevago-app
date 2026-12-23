<template>
  <ion-page>
    <ion-header>
      <ion-toolbar color="danger">
        <ion-buttons slot="start"><ion-back-button default-href="/tabs/explore" /></ion-buttons>
        <ion-title>TAE NA! 🚨</ion-title>
      </ion-toolbar>
      <DemoNotice />
      <OfflineBanner />
    </ion-header>

    <ion-content class="ion-padding">
      <div v-if="loc.loading" class="empty-state">
        <ion-spinner name="crescent" />
        <p>Refreshing your location...</p>
      </div>

      <div v-else-if="loc.emergencyIssue" class="empty-state">
        <span class="big">📍</span>
        <p>{{ loc.emergencyIssue }}</p>
        <ion-button @click="refreshCandidates()">Try again</ion-button>
      </div>

      <div v-else-if="isLoading || isFetching" class="empty-state">
        <ion-spinner name="crescent" />
        <p>Finding nearby restroom options...</p>
      </div>

      <div v-else-if="isError" class="empty-state">
        <p>Could not load nearby places.</p>
        <ion-button @click="refreshCandidates()">Try again</ion-button>
      </div>

      <div v-else-if="!resultsMatch || !current" class="empty-state">
        <span class="big">😰</span>
        <p v-if="!resultsMatch">Your location changed. Search again for current suggestions.</p>
        <p v-else>No suitable restroom options within {{ formatDistance(EMERGENCY_RADIUS_M) }}. Try asking a nearby business or public facility.</p>
        <ion-button @click="refreshCandidates()">Search again</ion-button>
        <ion-button fill="outline" router-link="/tabs/explore">Back to Explore</ion-button>
      </div>

      <template v-else>
        <p class="muted">Suggested restroom ({{ index + 1 }} of {{ ranked.length }})</p>
        <ion-card class="hero">
          <ion-card-content>
            <div class="distance">{{ formatDistance(current.distanceM) }}</div>
            <p class="dist">Straight-line distance</p>
            <h2>{{ current.name }}</h2>
            <p class="muted">{{ current.locationHint ?? PLACE_TYPE_LABEL[current.type] }}</p>
            <div class="badges">
              <ion-badge :color="availabilityColor(currentAvailability)">{{ availabilityLabel(currentAvailability) }}</ion-badge>
              <ion-badge :color="current.access === 'free' ? 'success' : 'warning'">{{ accessText }}</ion-badge>
              <ion-badge v-if="current.status === 'pending'" color="warning">Unverified</ion-badge>
              <ion-badge v-if="hasEnoughRatings(current.ratingCount)" color="medium">★ {{ current.score.toFixed(1) }}</ion-badge>
              <span v-for="f in confirmedFeatures(current.features, 3)" :key="f">{{ FEATURE_LABEL[f].emoji }}</span>
            </div>
            <p class="confirmation">{{ confirmationLabel(current, scheduleNow) }}</p>
            <p class="availability-note" role="status">{{ availabilityNote }}</p>
            <p v-if="offline" class="offline-freshness" role="status">
              Offline: {{ appEnvironment.dataSource === 'mock' ? 'this suggestion uses local sample data and reported hours, not live information.' : 'previously loaded shared results may be out of date.' }}
              Check access before going. Walking directions may not load.
            </p>
          </ion-card-content>
        </ion-card>

        <p v-if="actionNotice" class="availability-note" role="status">{{ actionNotice }}</p>
        <WalkingDirectionsButton :key="current.id" :destination="current.location" color="danger" size="large"
          :before-open="directionsGuard(current)" />
        <ion-button expand="block" fill="clear" :disabled="index >= ranked.length - 1" @click="showNext()">Not this one, show next</ion-button>
        <ion-button expand="block" fill="clear" size="small" :router-link="`/place/${current.id}`">See details</ion-button>
        <ion-button expand="block" fill="outline" @click="refreshCandidates()">Refresh search</ion-button>
      </template>
    </ion-content>
  </ion-page>
</template>

<script setup lang="ts">
import { appEnvironment } from '@/config/environment'
import DemoNotice from '@/components/DemoNotice.vue'
import OfflineBanner from '@/components/OfflineBanner.vue'
import { IonBackButton, IonBadge, IonButton, IonButtons, IonCard, IonCardContent, IonContent, IonHeader, IonPage, IonSpinner, IonTitle, IonToolbar, onIonViewWillEnter } from '@ionic/vue'
import WalkingDirectionsButton from '@/components/WalkingDirectionsButton.vue'
import { computed, ref, watch } from 'vue'
import { useEmergencyCandidates } from '@/composables/queries'
import { useNetwork } from '@/composables/useNetwork'
import { ACCESS_LABEL, FEATURE_LABEL, PLACE_TYPE_LABEL } from '@/constants/labels'
import { matchesEmergencyOrigin, rankForEmergency } from '@/services/emergency'
import { EMERGENCY_RADIUS_M, EMERGENCY_RESULT_LIMIT } from '@/constants/rules'
import { availabilityAt, availabilityColor, availabilityLabel, confirmationLabel } from '@/services/time'
import type { Availability, PlaceView } from '@/types'
import { formatDistance } from '@/services/geo'
import { confirmedFeatures, hasEnoughRatings } from '@/services/scoring'
import { useLocationStore } from '@/stores/location'

const loc = useLocationStore()
const { offline } = useNetwork()
const { data, isLoading, isFetching, isError, refetch } = useEmergencyCandidates()
const chosenId = ref<string | null>(null)
const actionNotice = ref('')
// Re-evaluate cached schedules at minute boundaries without GPS polling.
const scheduleNow = computed(() => {
  void loc.clockMinute
  return new Date()
})
const resultsMatch = computed(() => matchesEmergencyOrigin(data.value, loc.position))
const ranked = computed(() => resultsMatch.value
  ? rankForEmergency(data.value!.places, EMERGENCY_RESULT_LIMIT, scheduleNow.value) : [])
// A new GPS origin temporarily has no matching results. Keep the selected ID
// until a trustworthy, settled search confirms it is no longer eligible.
watch([ranked, resultsMatch, isLoading, isFetching, isError, () => loc.emergencyIssue],
  ([list, matches, loading, fetching, failed, issue]) => {
    if (matches && !loading && !fetching && !failed && !issue &&
        chosenId.value && !list.some(p => p.id === chosenId.value)) chosenId.value = null
  })
const index = computed(() => Math.max(0, ranked.value.findIndex(p => p.id === chosenId.value)))
const current = computed(() => ranked.value[index.value])
const currentAvailability = computed<Availability>(() => current.value
  ? availabilityAt(current.value, scheduleNow.value) : { state: 'unknown' })
const availabilityNote = computed(() => {
  if (currentAvailability.value.state === 'unknown') return 'Opening hours are unknown. Check access before going.'
  if (currentAvailability.value.state === 'closing_soon') return 'Scheduled to close soon. You may not arrive in time; check access first.'
  return 'Based on reported hours, not live availability. Check access before going.'
})
const accessText = computed(() =>
  current.value?.access === 'paid' && current.value.pricePhp ? `Paid ₱${current.value.pricePhp}` : current.value ? ACCESS_LABEL[current.value.access] : '',
)

async function refreshCandidates(interactive = true) {
  chosenId.value = null
  actionNotice.value = ''
  await loc.refresh(interactive)
  if (!loc.emergencyIssue) await refetch()
}
onIonViewWillEnter(() => refreshCandidates(false))

function showNext() {
  const next = ranked.value[index.value + 1]
  if (next) {
    chosenId.value = next.id
    actionNotice.value = ''
  }
}

function directionsGuard(candidate: PlaceView) {
  // Bind the guard to the same candidate rendered by the link (not merely
  // whatever is current if the schedule or GPS changes before the click).
  return () => {
    try {
      const position = loc.requireEmergencyPosition()
      if (!matchesEmergencyOrigin(data.value, position) || isLoading.value || isFetching.value || isError.value) {
        void refreshCandidates()
        return false
      }
      const latest = rankForEmergency(data.value.places, EMERGENCY_RESULT_LIMIT, new Date())
        .find(p => p.id === candidate.id)
      if (current.value?.id !== candidate.id || !latest ||
          latest.location.lat !== candidate.location.lat || latest.location.lng !== candidate.location.lng) {
        actionNotice.value = 'This suggestion has changed. Choose another option or refresh the search.'
        return false
      }
      // Remember even the first (implicitly selected) option before leaving for Maps.
      chosenId.value = candidate.id
      return true
    } catch {
      void refreshCandidates()
      return false
    }
  }
}
</script>

<style scoped>
.hero { margin: 8px 0 16px; text-align: center; }
.distance { font-size: clamp(2rem, 9vw, 3.5rem); font-weight: 800; line-height: 1; color: var(--ion-color-danger); }
.dist { margin: 4px 0 12px; color: var(--ion-color-medium); }
h2 { margin: 0 0 4px; }
.confirmation, .availability-note { margin: 10px 0 0; font-size: 0.8rem; overflow-wrap: anywhere; }
.offline-freshness { margin: 10px 0 0; padding: 8px; font-size: 0.8rem; color: #593c00; background: #fff3cf; border-radius: 8px; overflow-wrap: anywhere; }
.availability-note { color: var(--ion-color-medium-shade); }
.badges ion-badge { white-space: normal; }
.badges { display: flex; justify-content: center; flex-wrap: wrap; gap: 6px; margin-top: 12px; }
</style>
