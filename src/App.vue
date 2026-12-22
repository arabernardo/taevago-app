<template>
  <ion-app>
    <ion-router-outlet />
    <AppUpdatePrompt :visible="showPrompt" :applying="applying"
      :reload-required="reloadRequired" :error="updateError"
      @later="later" @update="updateNow" />
  </ion-app>
</template>

<script setup lang="ts">
import { IonApp, IonRouterOutlet } from '@ionic/vue'
import { onMounted, onUnmounted, watch } from 'vue'
import { useRoute } from 'vue-router'
import { useIsMutating, useQueryClient } from '@tanstack/vue-query'
import AppUpdatePrompt from '@/components/AppUpdatePrompt.vue'
import { usePWA } from '@/composables/usePWA'
import { hasUpdateBlockers } from '@/composables/useUpdateGuard'
import { isAuthPreviewRoute } from '@/config/authRoutes'
import { useLocationStore } from '@/stores/location'
import { useSettingsStore } from '@/stores/settings'

useSettingsStore() // applies only allowed developer settings to the mock layer
const location = useLocationStore()
const route = useRoute()
const queryClient = useQueryClient()
const pendingMutations = useIsMutating()
// Do not interrupt emergency use, the Add CR screen, cached unsaved drafts,
// open contribution dialogs, or any local/server mutation.
const { showPrompt, applying, reloadRequired, error: updateError, later, updateNow } = usePWA(() =>
  !/^\/(?:emergency|tabs\/add)\/?$/.test(route.path) &&
  !isAuthPreviewRoute(route.path) &&
  !hasUpdateBlockers.value && pendingMutations.value === 0 && queryClient.isMutating() === 0,
)
function onVisibilityChange() {
  if (!isAuthPreviewRoute(route.path) && document.visibilityState === 'visible') void location.refresh()
}
function onPageShow(event: PageTransitionEvent) {
  if (!isAuthPreviewRoute(route.path) && event.persisted) void location.refresh()
}
onMounted(() => {
  if (!isAuthPreviewRoute(route.path)) void location.ensure()
  document.addEventListener('visibilitychange', onVisibilityChange)
  window.addEventListener('pageshow', onPageShow)
})
watch(() => isAuthPreviewRoute(route.path), (isPublic, wasPublic) => {
  if (wasPublic && !isPublic) void location.ensure()
})
onUnmounted(() => {
  document.removeEventListener('visibilitychange', onVisibilityChange)
  window.removeEventListener('pageshow', onPageShow)
})
</script>
