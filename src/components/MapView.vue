<template>
  <section class="map" :class="{ 'map-picker': picking }" :aria-label="picking ? 'Choose restroom location' : 'Nearby restroom map'">
    <div ref="container" class="map-canvas" />

    <template v-if="status === 'ready'">
      <div class="map-hud">
        <div class="map-hint">
          <strong>{{ formatDistance(radiusM) }} {{ picking ? 'contribution radius' : 'search radius' }}</strong>
          <span>{{ MAP_LOCATION_LABELS[locationStatus ?? 'reported'] }}</span>
        </div>
        <button type="button" class="map-recenter" aria-label="Recenter map on reported location"
          title="Recenter map" @click="recenter()">
          <ion-icon :icon="locateOutline" aria-hidden="true" />
        </button>
        <div v-if="warning" class="map-warning">
          <span role="status">{{ warning }}</span>
          <div class="map-actions">
            <ion-button size="small" :disabled="offline" @click="retry()">Retry map</ion-button>
            <ion-button size="small" fill="outline" @click="emit('show-list')">{{ picking ? 'Cancel map picker' : 'Use list view' }}</ion-button>
          </div>
        </div>
      </div>
      <section v-if="clusterChoice" class="cluster-choice" aria-label="Restrooms in this group">
        <header>
          <strong>{{ clusterChoice.count }} restrooms here</strong>
          <ion-button size="small" fill="clear" aria-label="Close group" @click="closeCluster()">Close</ion-button>
        </header>
        <div class="cluster-members">
          <button v-for="place in clusterChoice.places" :key="place.id" type="button"
            :aria-pressed="selectedId === place.id" @click="choosePlace(place.id)">
            <span>{{ place.name }}</span>
            <small v-if="place.status === 'pending'">Unverified</small>
          </button>
        </div>
        <ion-button v-if="clusterChoice.places.length < clusterChoice.count" size="small" fill="outline" @click="emit('show-list')">
          See all nearby in list
        </ion-button>
      </section>
    </template>

    <div v-else class="map-message" role="status">
      <template v-if="status === 'loading'">
        <ion-spinner name="crescent" />
        <p>{{ slow ? 'Street map is taking longer than usual. You can keep going without it.' : 'Loading street map...' }}</p>
      </template>
      <p v-else>{{ error }}</p>
      <div class="map-actions">
        <ion-button v-if="status === 'error'" size="small" :disabled="offline" @click="retry()">Retry map</ion-button>
        <ion-button size="small" fill="outline" @click="emit('show-list')">{{ picking ? 'Cancel map picker' : 'Use list view' }}</ion-button>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import 'maplibre-gl/dist/maplibre-gl.css'
import { IonButton, IonIcon, IonSpinner } from '@ionic/vue'
import { locateOutline } from 'ionicons/icons'
import { MAP_LOCATION_LABELS, type MapLocationStatus } from '@/config/map'
import { ref } from 'vue'
import { useMap } from '@/composables/useMap'
import { formatDistance } from '@/services/geo'
import type { LatLng, PlaceView } from '@/types'

/** Keep the existing map inputs and selection event; add an optional list fallback. */
const props = defineProps<{ center: LatLng; places: PlaceView[]; radiusM: number; selectedId?: string | null; locationStatus?: MapLocationStatus; picking?: boolean; pickedPosition?: LatLng | null }>()
const emit = defineEmits<{ select: [id: string]; pick: [position: LatLng]; 'show-list': [] }>()
const container = ref<HTMLElement | null>(null)
const { status, error, warning, offline, slow, canPick, clusterChoice, closeCluster, choosePlace, retry, resize, recenter, pickMapCenter } = useMap(container, props, id => emit('select', id), undefined, position => emit('pick', position))
defineExpose({ resize, pickMapCenter, status, canPick })
</script>

<style scoped>
.map {
  position: relative;
  margin: 12px;
  flex: 1 0 200px;
  min-height: 200px;
  min-width: 0;
  border-radius: 16px;
  overflow: hidden;
  background: #e6f4f1;
  border: 1px solid #d5dee0;
  isolation: isolate;
}
.map-picker { height: clamp(240px, 45dvh, 380px); flex: none; margin: 0; }
.map-canvas { position: absolute; inset: 0; }
.map-canvas :deep(.taevago-map-picked-pin) {
  width: 38px; height: 38px; border: 2px solid #fff; border-radius: 10px;
  box-shadow: 0 0 0 2px #087d6d, 0 2px 6px rgba(0,0,0,.25);
  z-index: 3; pointer-events: none;
}
.map-hud {
  position: absolute; top: 8px; left: 8px;
  z-index: 3; max-width: calc(100% - 72px);
  display: flex; flex-wrap: wrap; align-items: flex-start; gap: 6px;
  pointer-events: none;
}
.map-hint, .map-warning {
  padding: 5px 10px; border-radius: 12px;
  background: rgba(255,255,255,.95); color: #425653;
  font-size: 0.75rem; overflow-wrap: anywhere; min-width: 0;
}
.map-hint { flex: 0 1 auto; max-width: 100%; }
.map-hint strong, .map-hint span { display: block; }
.map-warning { flex-basis: 100%; max-width: 100%; }
.map-warning .map-actions { pointer-events: auto; justify-content: flex-start; }
.map-warning .map-actions ion-button { margin: 0; }
.map-recenter {
  display: grid; place-items: center; width: 44px; height: 44px;
  flex: 0 0 44px; padding: 0; border: 1px solid #d5dee0; border-radius: 8px;
  color: #087d6d; background: #fff; box-shadow: 0 1px 4px rgba(0,0,0,.2);
  font-size: 24px; cursor: pointer; pointer-events: auto;
}
.map-recenter:focus-visible { outline: 3px solid #085c51; outline-offset: 2px; }
.map-message {
  position: absolute; inset: 0; display: flex; flex-direction: column;
  align-items: center; justify-content: center; gap: 8px;
  padding: 16px; text-align: center; color: #425653;
  background: #e6f4f1; overflow: auto;
}
.map-message p { margin: 0; }
.map-actions { display: flex; flex-wrap: wrap; justify-content: center; gap: 4px; }
.map-actions ion-button { min-height: 44px; }
.map-canvas :deep(.taevago-map-pin),
.map-canvas :deep(.taevago-map-cluster) {
  width: 46px; height: 46px; display: grid; place-items: center; padding: 0;
  background: #fff; border: 2px solid var(--ion-color-primary); border-radius: 50%;
  box-shadow: 0 2px 6px rgba(0,0,0,.25); cursor: pointer;
}
.map-canvas :deep(.taevago-map-pin img) {
  width: 32px; height: 32px; border-radius: 8px; pointer-events: none;
}
.map-canvas :deep(.taevago-map-pin.pending) { border-style: dashed; border-color: #ba7910; }
.map-canvas :deep(.taevago-map-pin.selected) { z-index: 2; background: #c6f1e8; outline: 3px solid var(--ion-color-primary); }
.map-canvas :deep(.taevago-map-cluster) {
  width: 48px; height: 48px; color: #fff; background: #087d6d; border: 3px solid white;
  outline: 2px solid #087d6d; font-size: 1rem; font-weight: 800; z-index: 1;
}
.map-canvas :deep(.taevago-map-pin:focus-visible),
.map-canvas :deep(.taevago-map-cluster:focus-visible) { outline: 3px solid #085c51; outline-offset: 2px; z-index: 3; }
.cluster-choice {
  position: absolute; z-index: 4; left: 8px; right: 8px; bottom: 34px;
  max-height: calc(100% - 48px); display: flex; flex-direction: column;
  background: var(--ion-background-color); color: var(--ion-text-color, #182522);
  border: 1px solid #d5dee0; border-radius: 12px; padding: 8px 12px;
  box-shadow: 0 4px 16px rgba(0,0,0,.18); overflow: auto;
}
.cluster-choice header { display: flex; align-items: center; justify-content: space-between; gap: 4px; }
.cluster-choice header ion-button { min-height: 44px; margin: 0; }
.cluster-members { overflow-y: auto; min-height: 44px; }
.cluster-members button {
  display: block; width: 100%; min-height: 44px; padding: 8px 4px;
  background: transparent; color: inherit; text-align: left; font: inherit;
  border-bottom: 1px solid #d5dee0; overflow-wrap: anywhere;
}
.cluster-members button[aria-pressed="true"] { font-weight: 700; color: #087d6d; }
.cluster-members small { display: block; color: #8a5a00; }
.map-canvas :deep(.taevago-map-location) {
  width: 16px; height: 16px; border-radius: 50%;
  background: #2f80ed; border: 3px solid white;
  box-shadow: 0 0 0 6px rgba(47,128,237,.25);
  pointer-events: none;
}
.map-canvas :deep(.taevago-map-location[data-location-status="mock"]) {
  background: #7c3aed; box-shadow: 0 0 0 6px rgba(124,58,237,.22);
}
.map-canvas :deep(.taevago-map-location[data-location-status="uncertain"]) {
  background: #ba7910; box-shadow: 0 0 0 6px rgba(186,121,16,.22);
}
.map-canvas :deep(.maplibregl-ctrl-group button) { width: 44px; height: 44px; }
.map-canvas :deep(.maplibregl-ctrl-bottom-right) { max-width: 100%; }
.map-canvas :deep(.maplibregl-ctrl-attrib) { white-space: normal; overflow-wrap: anywhere; }
</style>
