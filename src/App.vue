<template>
  <ion-app>
    <ion-router-outlet />
  </ion-app>
</template>

<script setup lang="ts">
import { IonApp, IonRouterOutlet } from '@ionic/vue'
import { onMounted, onUnmounted } from 'vue'
import { useLocationStore } from '@/stores/location'
import { useSettingsStore } from '@/stores/settings'

useSettingsStore() // applies only allowed developer settings to the mock layer
const location = useLocationStore()
function onVisibilityChange() {
  if (document.visibilityState === 'visible') void location.refresh()
}
function onPageShow(event: PageTransitionEvent) {
  if (event.persisted) void location.refresh()
}
onMounted(() => {
  void location.ensure()
  document.addEventListener('visibilitychange', onVisibilityChange)
  window.addEventListener('pageshow', onPageShow)
})
onUnmounted(() => {
  document.removeEventListener('visibilitychange', onVisibilityChange)
  window.removeEventListener('pageshow', onPageShow)
})
</script>
