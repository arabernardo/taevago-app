<template>
  <div v-if="message" class="location-notice" role="status">
    <span>{{ message }}</span>
    <ion-button size="small" fill="outline" :disabled="loc.loading" @click="loc.refresh()">Refresh location</ion-button>
  </div>
</template>

<script setup lang="ts">
import { IonButton } from '@ionic/vue'
import { useLocationStore } from '@/stores/location'

defineProps<{ message: string | null }>()
const loc = useLocationStore()
</script>

<style scoped>
.location-notice {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  justify-content: space-between;
  gap: 4px 12px;
  padding: 8px 16px;
  background: #fff3cf;
  color: #593c00;
  font-size: 0.8rem;
  overflow-wrap: anywhere;
}
.location-notice span { flex: 1 1 160px; }
.location-notice ion-button { min-height: 44px; margin: 0; --color: #593c00; --border-color: #593c00; }
</style>
