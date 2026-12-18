<template>
  <section class="map" aria-label="Nearby restroom map">
    <div ref="container" class="map-canvas" />

    <template v-if="status === 'ready'">
      <span v-if="warning" class="map-hint" role="status">{{ warning }}</span>
      <span v-else class="map-hint">
        {{ formatDistance(radiusM) }} radius<template v-if="!selectedId && places.length"> · Tap a pin</template>
      </span>
    </template>

    <div v-else class="map-message" role="status">
      <template v-if="status === 'loading'">
        <ion-spinner name="crescent" />
        <p>Loading street map...</p>
      </template>
      <p v-else>{{ error }}</p>
      <div class="map-actions">
        <ion-button v-if="status === 'error'" size="small" @click="retry()">Retry map</ion-button>
        <ion-button size="small" fill="outline" @click="emit('show-list')">Use list view</ion-button>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import 'maplibre-gl/dist/maplibre-gl.css'
import { IonButton, IonSpinner } from '@ionic/vue'
import { ref } from 'vue'
import { useMap } from '@/composables/useMap'
import { formatDistance } from '@/services/geo'
import type { LatLng, PlaceView } from '@/types'

/** Keep the existing map inputs and selection event; add an optional list fallback. */
const props = defineProps<{ center: LatLng; places: PlaceView[]; radiusM: number; selectedId?: string | null }>()
const emit = defineEmits<{ select: [id: string]; 'show-list': [] }>()
const container = ref<HTMLElement | null>(null)
const { status, error, warning, retry, resize } = useMap(container, props, id => emit('select', id))
defineExpose({ resize })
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
.map-canvas { position: absolute; inset: 0; }
.map-hint {
  position: absolute; top: 8px; left: 8px;
  max-width: calc(100% - 72px);
  padding: 5px 10px; border-radius: 12px;
  background: rgba(255,255,255,.95); color: #425653;
  font-size: 0.75rem; pointer-events: none;
}
.map-message {
  position: absolute; inset: 0; display: flex; flex-direction: column;
  align-items: center; justify-content: center; gap: 8px;
  padding: 16px; text-align: center; color: #425653;
  background: #e6f4f1; overflow: auto;
}
.map-message p { margin: 0; }
.map-actions { display: flex; flex-wrap: wrap; justify-content: center; gap: 4px; }
.map-actions ion-button { min-height: 44px; }
.map-canvas :deep(.taevago-map-pin) {
  font-size: 1.3rem; line-height: 1; background: #fff;
  border: 2px solid var(--ion-color-primary); border-radius: 50%;
  width: 44px; height: 44px; display: grid; place-items: center; padding: 0;
  box-shadow: 0 2px 6px rgba(0,0,0,.2); cursor: pointer;
}
.map-canvas :deep(.taevago-map-pin.pending) { border-style: dashed; border-color: #ba7910; }
.map-canvas :deep(.taevago-map-pin.selected) { z-index: 2; background: #c6f1e8; outline: 3px solid var(--ion-color-primary); }
.map-canvas :deep(.taevago-map-pin:focus-visible) { outline: 3px solid var(--ion-color-primary); outline-offset: 2px; z-index: 3; }
.map-canvas :deep(.taevago-map-location) {
  width: 16px; height: 16px; border-radius: 50%;
  background: #2f80ed; border: 3px solid white;
  box-shadow: 0 0 0 6px rgba(47,128,237,.25);
  pointer-events: none;
}
.map-canvas :deep(.maplibregl-ctrl-group button) { width: 44px; height: 44px; }
.map-canvas :deep(.maplibregl-ctrl-bottom-right) { max-width: 100%; }
.map-canvas :deep(.maplibregl-ctrl-attrib) { white-space: normal; overflow-wrap: anywhere; }
</style>
