<template>
  <ion-page>
    <ion-header>
      <ion-toolbar>
        <ion-title>Taevago 🚽</ion-title>
        <ion-buttons slot="end">
          <ion-button @click="filterOpen = true">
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
    </ion-header>

    <ion-content>
      <ion-refresher slot="fixed" @ionRefresh="onRefresh($event)">
        <ion-refresher-content />
      </ion-refresher>

      <div v-if="loc.error" class="empty-state">
        <span class="big">📍</span>
        <p>{{ loc.error }}</p>
        <ion-button @click="loc.refresh()">Try again</ion-button>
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
        <template v-if="view === 'map'">
          <MapView :center="loc.position" :places="places" :radius-m="filters.radiusM" :selected-id="selectedId" @select="selectedId = $event" />
          <PlaceCard v-if="selected" :place="selected" />
          <p v-else-if="places.length" class="muted hint">Tap a pin to see details.</p>
        </template>

        <template v-else>
          <p class="section-title">{{ places.length }} nearby · within {{ formatDistance(filters.radiusM) }}</p>
          <PlaceCard v-for="p in places" :key="p.id" :place="p" />
        </template>

        <div v-if="!places.length" class="empty-state">
          <span class="big">🕳️</span>
          <p>No CR found within {{ formatDistance(filters.radiusM) }} with these filters.</p>
          <ion-button fill="outline" @click="filters.reset()">Clear filters</ion-button>
          <ion-button router-link="/tabs/add">Add one</ion-button>
        </div>
        <div class="spacer" />
      </template>

      <div class="emergency-wrap" slot="fixed">
        <ion-button class="emergency" color="danger" shape="round" size="large" router-link="/emergency">
          🚨&nbsp;TAE NA! Find nearest
        </ion-button>
      </div>
    </ion-content>

    <FilterSheet :open="filterOpen" @close="filterOpen = false" />
  </ion-page>
</template>

<script setup lang="ts">
import {
  IonBadge, IonButton, IonButtons, IonContent, IonHeader, IonIcon, IonLabel, IonPage, IonRefresher,
  IonRefresherContent, IonSegment, IonSegmentButton, IonSpinner, IonTitle, IonToolbar,
} from '@ionic/vue'
import { optionsOutline } from 'ionicons/icons'
import { computed, ref, watch } from 'vue'
import FilterSheet from '@/components/FilterSheet.vue'
import MapView from '@/components/MapView.vue'
import PlaceCard from '@/components/PlaceCard.vue'
import { useNearbyPlaces } from '@/composables/queries'
import { formatDistance } from '@/services/geo'
import { useFiltersStore } from '@/stores/filters'
import { useLocationStore } from '@/stores/location'

const loc = useLocationStore()
const filters = useFiltersStore()
const { data: places, isLoading, isError, refetch } = useNearbyPlaces()

const view = ref<'map' | 'list'>('map')
const filterOpen = ref(false)
const selectedId = ref<string | null>(null)
const selected = computed(() => places.value?.find((p) => p.id === selectedId.value) ?? null)
watch(places, (list) => {
  if (selectedId.value && !list?.some((p) => p.id === selectedId.value)) selectedId.value = null
})

async function onRefresh(ev: CustomEvent) {
  await loc.refresh()
  await refetch()
  ;(ev.target as HTMLIonRefresherElement).complete()
}
</script>

<style scoped>
.count { position: absolute; top: 2px; right: 0; font-size: 0.65rem; }
.hint { text-align: center; font-size: 0.85rem; }
.spacer { height: 110px; }
.emergency-wrap { position: absolute; bottom: 16px; left: 0; right: 0; display: flex; justify-content: center; pointer-events: none; }
.emergency { pointer-events: auto; --box-shadow: 0 6px 18px rgba(229, 72, 77, 0.45); font-weight: 800; letter-spacing: 0.02em; }
</style>
