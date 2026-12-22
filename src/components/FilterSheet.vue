<template>
  <ion-modal :is-open="open" :initial-breakpoint="1" :breakpoints="[0, 1]" :handle="false" @didDismiss="emit('close')">
    <ion-header>
      <ion-toolbar>
        <ion-buttons slot="start"><ion-button @click="resetDraft">Reset</ion-button></ion-buttons>
        <ion-title>Filters</ion-title>
        <ion-buttons slot="end"><ion-button strong @click="apply">Apply</ion-button></ion-buttons>
      </ion-toolbar>
    </ion-header>
    <ion-content
      class="ion-padding"
      :scroll-y="true"
      :scroll-x="false">
      <p class="section-title" style="margin-left: 0">Search radius</p>
      <ion-segment v-model="draftRadius" :scrollable="true">
        <ion-segment-button v-for="r in RADIUS_OPTIONS" :key="r" :value="r"><ion-label>{{ formatDistance(r) }}</ion-label></ion-segment-button>
      </ion-segment>

      <p class="section-title" style="margin-left: 0">Sort by</p>
      <ion-segment v-model="draftSort">
        <ion-segment-button value="distance"><ion-label>Nearest</ion-label></ion-segment-button>
        <ion-segment-button value="rating"><ion-label>Best rated</ion-label></ion-segment-button>
      </ion-segment>

      <ion-list lines="none" class="toggles">
        <ion-item><ion-toggle v-model="draft.openNow">Open now (scheduled)</ion-toggle></ion-item>
        <ion-item><ion-toggle v-model="draft.freeOnly">Free only</ion-toggle></ion-item>
      </ion-list>

      <p class="section-title" style="margin-left: 0">Minimum rating</p>
      <ion-segment v-model="draft.minScore" :scrollable="true" aria-label="Minimum rating">
        <ion-segment-button :value="0"><ion-label>Any</ion-label></ion-segment-button>
        <ion-segment-button :value="3"><ion-label>3.0+</ion-label></ion-segment-button>
        <ion-segment-button :value="3.5"><ion-label>3.5+</ion-label></ion-segment-button>
        <ion-segment-button :value="4"><ion-label>4.0+</ion-label></ion-segment-button>
      </ion-segment>

      <p class="section-title" style="margin-left: 0">Must have</p>
      <FeatureChips v-model="draft.features" />
    </ion-content>
  </ion-modal>
</template>

<script setup lang="ts">
import {
  IonButton, IonButtons, IonContent, IonHeader, IonItem, IonLabel, IonList, IonModal, IonSegment,
  IonSegmentButton, IonTitle, IonToggle, IonToolbar,
} from '@ionic/vue'
import { ref, watch } from 'vue'
import { formatDistance } from '@/services/geo'
import { RADIUS_OPTIONS, defaultFilters, useFiltersStore } from '@/stores/filters'
import type { PlaceFilters, SortKey } from '@/types'
import FeatureChips from './FeatureChips.vue'

const props = defineProps<{ open: boolean }>()
const emit = defineEmits<{ close: [] }>()
const store = useFiltersStore()

const draft = ref<PlaceFilters>(defaultFilters())
const draftRadius = ref<number>(store.radiusM)
const draftSort = ref<SortKey>(store.sort)

function syncFromStore() {
  draft.value = { ...store.filters, features: [...store.filters.features] }
  draftRadius.value = store.radiusM
  draftSort.value = store.sort
}
function resetDraft() {
  draft.value = defaultFilters()
  draftRadius.value = 1000
  draftSort.value = 'distance'
}
function apply() {
  store.apply(draft.value, draftRadius.value, draftSort.value)
  emit('close')
}
watch(() => props.open, (v) => v && syncFromStore(), { immediate: true })
</script>

<style scoped>
.toggles { margin: 12px 0; }
</style>
