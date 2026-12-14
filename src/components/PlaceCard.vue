<template>
  <ion-card class="place-card" button :router-link="`/place/${place.id}`">
    <ion-card-content>
      <div class="top">
        <div class="main">
          <h3>{{ place.name }}</h3>
          <p class="muted">
            {{ PLACE_TYPE_LABEL[place.type] }} · {{ formatDistance(place.distanceM) }} ·
            {{ walkingMinutes(place.distanceM) }} min walk
          </p>
        </div>
        <div class="score">
          <template v-if="hasEnoughRatings(place.ratingCount)">
            <ion-icon :icon="star" /> {{ place.score.toFixed(1) }}
            <small>({{ place.ratingCount }})</small>
          </template>
          <span v-else class="muted">New</span>
        </div>
      </div>
      <div class="badges">
        <ion-badge :color="place.isOpen ? 'success' : 'medium'">{{ place.isOpen ? 'Open' : 'Closed now' }}</ion-badge>
        <ion-badge color="tertiary">{{ accessText }}</ion-badge>
        <ion-badge v-if="place.status === 'pending'" color="warning">Unverified</ion-badge>
        <span v-for="f in topFeatures" :key="f" class="emoji" :title="FEATURE_LABEL[f].label">{{ FEATURE_LABEL[f].emoji }}</span>
      </div>
    </ion-card-content>
  </ion-card>
</template>

<script setup lang="ts">
import { IonBadge, IonCard, IonCardContent, IonIcon } from '@ionic/vue'
import { star } from 'ionicons/icons'
import { computed } from 'vue'
import { ACCESS_LABEL, FEATURE_LABEL, PLACE_TYPE_LABEL } from '@/constants/labels'
import { formatDistance, walkingMinutes } from '@/services/geo'
import { confirmedFeatures, hasEnoughRatings } from '@/services/scoring'
import type { PlaceView } from '@/types'

const props = defineProps<{ place: PlaceView }>()
const topFeatures = computed(() => confirmedFeatures(props.place.features, 4))
const accessText = computed(() =>
  props.place.access === 'paid' && props.place.pricePhp ? `Paid ₱${props.place.pricePhp}` : ACCESS_LABEL[props.place.access],
)
</script>

<style scoped>
.place-card { margin: 8px 12px; }
.top { display: flex; justify-content: space-between; gap: 12px; }
h3 { margin: 0 0 2px; font-size: 1.05rem; font-weight: 700; color: var(--ion-text-color); }
p { margin: 0; font-size: 0.85rem; }
.score { white-space: nowrap; font-weight: 700; color: #b7791f; }
.score small { font-weight: 400; color: var(--ion-color-medium); }
.badges { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; margin-top: 10px; }
.emoji { font-size: 1.1rem; }
</style>
