<template>
  <ion-app>
    <ion-router-outlet />
  </ion-app>
</template>

<script setup lang="ts">
import { IonApp, IonRouterOutlet } from '@ionic/vue'
import { onMounted } from 'vue'
import { useLocationStore } from '@/stores/location'
import { useSettingsStore } from '@/stores/settings'

useSettingsStore() // applies only allowed developer settings to the mock layer
const location = useLocationStore()
onMounted(() => location.ensure())
</script>
