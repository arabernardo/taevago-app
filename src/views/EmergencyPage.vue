<template>
  <ion-page>
    <ion-header>
      <ion-toolbar color="danger">
        <ion-buttons slot="start"><ion-back-button default-href="/tabs/explore" /></ion-buttons>
        <ion-title>TAE NA! 🚨</ion-title>
      </ion-toolbar>
      <DemoNotice />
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
        <p>Finding nearby open CRs...</p>
      </div>

      <div v-else-if="isError" class="empty-state">
        <p>Could not load nearby places.</p>
        <ion-button @click="refreshCandidates()">Try again</ion-button>
      </div>

      <div v-else-if="!current" class="empty-state">
        <span class="big">😰</span>
        <p>No open CR within 3 km. Try a gas station or restaurant nearby, and add it here afterwards!</p>
        <ion-button router-link="/tabs/add">Add a CR</ion-button>
      </div>

      <template v-else>
        <p class="muted">Suggested open CR ({{ index + 1 }} of {{ ranked.length }})</p>
        <ion-card class="hero">
          <ion-card-content>
            <div class="distance">{{ formatDistance(current.distanceM) }}</div>
            <p class="dist">Straight-line distance</p>
            <h2>{{ current.name }}</h2>
            <p class="muted">{{ current.locationHint ?? PLACE_TYPE_LABEL[current.type] }}</p>
            <div class="badges">
              <ion-badge :color="current.access === 'free' ? 'success' : 'warning'">{{ accessText }}</ion-badge>
              <ion-badge v-if="current.status === 'pending'" color="warning">Unverified</ion-badge>
              <ion-badge v-if="hasEnoughRatings(current.ratingCount)" color="medium">★ {{ current.score.toFixed(1) }}</ion-badge>
              <span v-for="f in confirmedFeatures(current.features, 3)" :key="f">{{ FEATURE_LABEL[f].emoji }}</span>
            </div>
          </ion-card-content>
        </ion-card>

        <WalkingDirectionsButton :destination="current.location" color="danger" size="large"
          :before-open="canOpenDirections" />
        <ion-button expand="block" fill="clear" :disabled="index >= ranked.length - 1" @click="index++">Not this one, show next</ion-button>
        <ion-button expand="block" fill="clear" size="small" :router-link="`/place/${current.id}`">See details</ion-button>
      </template>
    </ion-content>
  </ion-page>
</template>

<script setup lang="ts">
import DemoNotice from '@/components/DemoNotice.vue'
import { IonBackButton, IonBadge, IonButton, IonButtons, IonCard, IonCardContent, IonContent, IonHeader, IonPage, IonSpinner, IonTitle, IonToolbar, onIonViewWillEnter } from '@ionic/vue'
import WalkingDirectionsButton from '@/components/WalkingDirectionsButton.vue'
import { computed, ref, watch } from 'vue'
import { useEmergencyCandidates } from '@/composables/queries'
import { ACCESS_LABEL, FEATURE_LABEL, PLACE_TYPE_LABEL } from '@/constants/labels'
import { rankForEmergency } from '@/services/emergency'
import { formatDistance } from '@/services/geo'
import { confirmedFeatures, hasEnoughRatings } from '@/services/scoring'
import { useLocationStore } from '@/stores/location'

const loc = useLocationStore()
const { data, isLoading, isFetching, isError, refetch } = useEmergencyCandidates()
async function refreshCandidates() {
  await loc.refresh()
  if (!loc.emergencyIssue) await refetch()
}
onIonViewWillEnter(refreshCandidates)
const ranked = computed(() => rankForEmergency(data.value ?? []))
const index = ref(0)
watch(ranked, () => (index.value = 0))
const current = computed(() => ranked.value[index.value])
const accessText = computed(() =>
  current.value?.access === 'paid' && current.value.pricePhp ? `Paid ₱${current.value.pricePhp}` : current.value ? ACCESS_LABEL[current.value.access] : '',
)
function canOpenDirections() {
  try {
    // Synchronous check before the browser follows the link or the native
    // launcher runs. Never open a stale emergency result during refresh.
    loc.requireEmergencyPosition()
    return !!current.value && !isLoading.value && !isFetching.value && !isError.value
  } catch {
    void refreshCandidates()
    return false
  }
}
</script>

<style scoped>
.hero { margin: 8px 0 16px; text-align: center; }
.distance { font-size: clamp(2rem, 9vw, 3.5rem); font-weight: 800; line-height: 1; color: var(--ion-color-danger); }
.dist { margin: 4px 0 12px; color: var(--ion-color-medium); }
h2 { margin: 0 0 4px; }
.badges { display: flex; justify-content: center; flex-wrap: wrap; gap: 6px; margin-top: 12px; }
</style>
