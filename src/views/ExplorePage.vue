<template>
  <ion-page>
    <ion-header>
      <ion-toolbar>
        <ion-title>Taevago 🚽</ion-title>
        <ion-buttons slot="end">
          <ion-button v-if="view === 'map'" aria-label="Refresh location and places" :disabled="loc.loading" @click="refreshNearby()">
            <ion-icon slot="icon-only" :icon="refreshOutline" />
          </ion-button>
          <ion-button aria-label="Filters" @click="filterOpen = true">
            <ion-icon slot="icon-only" :icon="optionsOutline" />
            <ion-badge v-if="filters.activeCount" color="danger" class="count">{{ filters.activeCount }}</ion-badge>
          </ion-button>
        </ion-buttons>
      </ion-toolbar>
      <ion-toolbar>
        <ion-segment v-model="view">
          <ion-segment-button value="map"><ion-label>Map</ion-label></ion-segment-button>
          <ion-segment-button value="list"><ion-label>List</ion-label></ion-segment-button>
        </ion-segment>
      </ion-toolbar>
      <DemoNotice />
      <OfflineBanner />
      <LocationNotice v-if="loc.position" :message="loc.emergencyIssue && !loc.loading ? 'Nearby distances may be unreliable. ' + loc.emergencyIssue : loc.emergencyIssue" />
    </ion-header>

    <ion-content>
      <ion-refresher slot="fixed" :disabled="view === 'map'" @ionRefresh="onRefresh($event)">
        <ion-refresher-content />
      </ion-refresher>

      <div v-if="loc.error" class="empty-state">
        <span class="big">📍</span>
        <p>{{ loc.error }}</p>
        <ion-button @click="loc.refresh()">{{ loc.permissionNeeded ? 'Allow location access' : 'Try again' }}</ion-button>
      </div>

      <div v-else-if="!loc.position || (isLoading && !places)" class="empty-state">
        <ion-spinner name="crescent" />
        <p>Looking for the nearest CR...</p>
      </div>

      <div v-else-if="isError" class="empty-state">
        <span class="big">😵</span>
        <p>Could not load places.</p>
        <ion-button @click="refetch()">Retry</ion-button>
      </div>

      <template v-else-if="places">
        <div v-if="view === 'map'" class="map-layout">
          <MapView ref="mapView" :center="loc.position" :location-status="mapLocationStatus" :places="places" :radius-m="filters.radiusM" :selected-id="selectedId" @select="selectedId = selectedId === $event ? null : $event" @show-list="view = 'list'" />
          <div v-if="selected" class="selected-place">
            <ion-button fill="clear" size="small" @click="selectedId = null">Clear selection</ion-button>
            <PlaceCard :place="selected" />
          </div>
          <section v-else-if="!places.length" class="map-no-results" aria-label="Nearby search results">
            <p role="status">{{ emptyMessage }}</p>
            <div class="map-empty-actions">
              <ion-button fill="outline" @click="filters.reset()">Clear filters</ion-button>
              <ion-button router-link="/tabs/add">Add one</ion-button>
            </div>
          </section>
        </div>

        <template v-else>
          <p class="section-title">{{ places.length }} nearby · within {{ formatDistance(filters.radiusM) }}</p>
          <PlaceCard v-for="p in places" :key="p.id" :place="p" />
          <div v-if="!places.length" class="empty-state">
            <span class="big">🕳️</span>
            <p>{{ emptyMessage }}</p>
            <ion-button fill="outline" @click="filters.reset()">Clear filters</ion-button>
            <ion-button router-link="/tabs/add">Add one</ion-button>
          </div>
        </template>
      </template>

    </ion-content>

    <ion-footer class="ion-no-border emergency-footer">
      <div class="emergency-wrap">
        <ion-button class="emergency" color="danger" shape="round" expand="block" router-link="/emergency">
          🚨&nbsp;TAE NA! Find nearest
        </ion-button>
      </div>
    </ion-footer>

    <FilterSheet :open="filterOpen" @close="filterOpen = false" />
  </ion-page>
</template>

<script setup lang="ts">
import DemoNotice from '@/components/DemoNotice.vue'
import OfflineBanner from '@/components/OfflineBanner.vue'
import LocationNotice from '@/components/LocationNotice.vue'
import {
  IonBadge, IonButton, IonButtons, IonContent, IonFooter, IonHeader, IonIcon, IonLabel, IonPage, IonRefresher,
  IonRefresherContent, IonSegment, IonSegmentButton, IonSpinner, IonTitle, IonToolbar, onIonViewDidEnter,
} from '@ionic/vue'
import { optionsOutline, refreshOutline } from 'ionicons/icons'
import { computed, ref, watch } from 'vue'
import FilterSheet from '@/components/FilterSheet.vue'
import MapView from '@/components/MapView.vue'
import PlaceCard from '@/components/PlaceCard.vue'
import { useNearbyPlaces } from '@/composables/queries'
import { usePersistedRef } from '@/composables/usePersistedRef'
import { useNetwork } from '@/composables/useNetwork'
import { formatDistance } from '@/services/geo'
import { useFiltersStore } from '@/stores/filters'
import { useLocationStore } from '@/stores/location'
import { appEnvironment } from '@/config/environment'
import type { MapLocationStatus } from '@/config/map'

const loc = useLocationStore()
const filters = useFiltersStore()
const emptyMessage = computed(() =>
  `No ${appEnvironment.dataSource === 'mock' ? 'sample CRs' : 'CRs'} found within ${formatDistance(filters.radiusM)} with these filters.`,
)
const mapLocationStatus = computed<MapLocationStatus>(() =>
  loc.fix?.isMock ? 'mock' : loc.emergencyIssue ? 'uncertain' : 'reported',
)
const { data: places, isLoading, isError, refetch } = useNearbyPlaces()

// Prefer the usable local list on an offline cold start. Do not force a
// view change or discard the user's map selection on later network changes.
const { offline } = useNetwork()
const offlineAtStart = offline.value
const view = usePersistedRef<'map' | 'list'>(
  'taevago.exploreView', offlineAtStart ? 'list' : 'map',
  (value): value is 'map' | 'list' => value === 'map' || value === 'list',
  value => offlineAtStart ? 'list' : value,
)
const mapView = ref<InstanceType<typeof MapView> | null>(null)
onIonViewDidEnter(() => mapView.value?.resize())
const filterOpen = ref(false)
const selectedId = ref<string | null>(null)
const selected = computed(() => places.value?.find((p) => p.id === selectedId.value) ?? null)
watch(places, (list) => {
  if (selectedId.value && !list?.some((p) => p.id === selectedId.value)) selectedId.value = null
})

async function refreshNearby() {
  await loc.refresh()
  if (loc.position) await refetch()
}

async function onRefresh(ev: CustomEvent) {
  try {
    await refreshNearby()
  } finally {
    ;(ev.target as HTMLIonRefresherElement).complete()
  }
}
</script>

<style scoped>
.count { position: absolute; top: 2px; right: 0; font-size: 0.65rem; }
.map-layout { display: flex; flex-direction: column; min-height: 100%; }
.map-no-results { flex: 0 0 auto; padding: 0 12px 8px; text-align: center; color: var(--ion-color-medium); }
.map-no-results p { margin: 0 0 4px; font-size: 0.875rem; }
.map-empty-actions { display: flex; flex-wrap: wrap; justify-content: center; gap: 4px; }
.map-empty-actions ion-button { min-height: 44px; margin: 0; }
.selected-place { flex: 0 0 auto; }
.selected-place > ion-button { display: block; margin: 0 12px 0 auto; width: fit-content; }
@media (orientation: landscape) and (max-height: 500px) {
  .map-layout { min-height: 0; }
}
.emergency-footer { background: var(--ion-background-color); }
.emergency-wrap { padding: 8px 16px 12px; }
.emergency { min-height: 52px; margin: 0 auto; max-width: 430px; font-size: clamp(0.85rem, 4vw, 1rem); --box-shadow: 0 6px 18px rgba(229, 72, 77, 0.45); font-weight: 800; letter-spacing: 0.02em; }
</style>
