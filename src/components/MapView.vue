<template>
  <div class="map">
    <div class="ring r2" />
    <div class="ring r1" />
    <div class="me" role="img" aria-label="You are here" />
    <button
      v-for="p in pins"
      :key="p.id"
      type="button"
      class="pin"
      :class="{ selected: p.id === selectedId, pending: p.status === 'pending' }"
      :style="{ left: `clamp(32px, ${p.x}%, calc(100% - 32px))`, top: `clamp(32px, ${p.y}%, calc(100% - 32px))` }"
      :aria-label="p.name"
      :aria-pressed="p.id === selectedId"
      @click="emit('select', p.id)"
    >
      🚽
    </button>
    <span v-if="!selectedId && places.length" class="map-hint">Tap a pin to see details.</span>
    <span class="label">{{ formatDistance(radiusM) }} radius · placeholder map</span>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { deltaMeters, formatDistance } from '@/services/geo'
import type { LatLng, PlaceView } from '@/types'

/**
 * Placeholder map. Its props/events are the contract a real map (Google Maps or MapLibre)
 * must satisfy: center, places, radius in; "select" out. Swap the inside later, keep the API.
 */
const props = defineProps<{ center: LatLng; places: PlaceView[]; radiusM: number; selectedId?: string | null }>()
const emit = defineEmits<{ select: [id: string] }>()

const pins = computed(() =>
  props.places.map((p) => {
    const { dx, dy } = deltaMeters(props.center, p.location)
    const x = 50 + (dx / props.radiusM) * 44
    const y = 50 - (dy / props.radiusM) * 44
    return { id: p.id, name: p.name, status: p.status, x: Math.min(95, Math.max(5, x)), y: Math.min(95, Math.max(5, y)) }
  }),
)
</script>

<style scoped>
.map {
  position: relative; margin: 12px; flex: 1 0 200px; min-height: 200px; border-radius: 16px; overflow: hidden;
  background: linear-gradient(135deg, #e6f4f1, #eef2f7);
  background-image: linear-gradient(#d9e4e1 1px, transparent 1px), linear-gradient(90deg, #d9e4e1 1px, transparent 1px);
  background-size: 32px 32px; border: 1px solid #d5dee0;
}
.ring { position: absolute; left: 50%; top: 50%; border: 1px dashed #9fbdb7; border-radius: 50%; transform: translate(-50%, -50%); }
.r1 { width: 44%; height: 44%; }
.r2 { width: 88%; height: 88%; }
.me { position: absolute; left: 50%; top: 50%; width: 16px; height: 16px; border-radius: 50%; background: #2f80ed; border: 3px solid #fff; box-shadow: 0 0 0 6px rgba(47, 128, 237, 0.25); transform: translate(-50%, -50%); }
.pin { position: absolute; transform: translate(-50%, -50%); font-size: 1.3rem; line-height: 1; background: #fff; border: 2px solid var(--ion-color-primary); border-radius: 50%; width: 44px; height: 44px; display: grid; place-items: center; padding: 0; box-shadow: 0 2px 6px rgba(0,0,0,.2); }
.pin:focus-visible { outline: 2px solid var(--ion-color-primary); outline-offset: 2px; z-index: 3; }
.pin.pending { border-style: dashed; border-color: var(--ion-color-warning); }
.pin.selected { transform: translate(-50%, -50%) scale(1.3); background: var(--ion-color-primary); z-index: 2; }
.map-hint { position: absolute; top: 8px; left: 50%; transform: translateX(-50%); max-width: calc(100% - 24px); padding: 4px 10px; border-radius: 12px; background: rgba(255,255,255,.92); color: #425653; font-size: 0.75rem; text-align: center; pointer-events: none; }
.label { pointer-events: none; position: absolute; left: 10px; bottom: 8px; font-size: 0.7rem; color: #6b7c7a; }
</style>
