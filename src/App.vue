<template>
  <ion-app>
    <ion-router-outlet v-if="isAuthPreviewRoute(route.path) || auth.coreAllowed" :key="outletKey" />
    <div v-else class="auth-loading" role="status">Checking your session…</div>
    <AppUpdatePrompt :visible="showPrompt" :applying="applying"
      :reload-required="reloadRequired" :error="updateError"
      @later="later" @update="updateNow" />
  </ion-app>
</template>

<script setup lang="ts">
import { IonApp, IonRouterOutlet } from '@ionic/vue'
import { computed, onMounted, onUnmounted, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useIsMutating, useQueryClient } from '@tanstack/vue-query'
import AppUpdatePrompt from '@/components/AppUpdatePrompt.vue'
import { usePWA } from '@/composables/usePWA'
import { hasUpdateBlockers } from '@/composables/useUpdateGuard'
import { isAuthPreviewRoute } from '@/config/authRoutes'
import { useAuthStore } from '@/stores/auth'
import { safeReturnPath } from '@/config/authAccess'
import { useLocationStore } from '@/stores/location'
import { useSettingsStore } from '@/stores/settings'

useSettingsStore() // applies only allowed developer settings to the mock layer
const location = useLocationStore()
const route = useRoute()
const router = useRouter()
const auth = useAuthStore()
const outletKey = computed(() => auth.coreAllowed ? auth.user?.id ?? 'guest' : 'guest')
const canUseLocation = () => auth.canAccessCore() && !isAuthPreviewRoute(route.path)
const queryClient = useQueryClient()
const pendingMutations = useIsMutating()
// Do not interrupt emergency use, the Add CR screen, cached unsaved drafts,
// open contribution dialogs, or any local/server mutation.
const { showPrompt, applying, reloadRequired, error: updateError, later, updateNow } = usePWA(() =>
  !/^\/(?:emergency|tabs\/add)\/?$/.test(route.path) &&
  auth.coreAllowed && !isAuthPreviewRoute(route.path) &&
  !hasUpdateBlockers.value && pendingMutations.value === 0 && queryClient.isMutating() === 0,
)
function onVisibilityChange() {
  if (canUseLocation() && document.visibilityState === 'visible') void location.refresh()
}
function onPageShow(event: PageTransitionEvent) {
  if (canUseLocation() && event.persisted) void location.refresh()
}
onMounted(() => {
  if (canUseLocation()) void location.ensure()
  document.addEventListener('visibilitychange', onVisibilityChange)
  window.addEventListener('pageshow', onPageShow)
})
watch([() => auth.coreAllowed, () => auth.user?.id], ([allowed, id], [wasAllowed, oldId]) => {
  if ((wasAllowed && !allowed) || id !== oldId) {
    location.clear()
    void queryClient.cancelQueries()
    queryClient.clear()
  }
  if (!allowed && !isAuthPreviewRoute(route.path)) {
    void router.replace({ path: '/login', query: { returnTo: safeReturnPath(route.path) } })
  }
  if (allowed && !isAuthPreviewRoute(route.path)) void location.ensure()
}, { flush: 'post' })
watch(() => route.path, () => { if (canUseLocation()) void location.ensure() })
onUnmounted(() => {
  document.removeEventListener('visibilitychange', onVisibilityChange)
  window.removeEventListener('pageshow', onPageShow)
})
</script>

<style scoped>
.auth-loading { padding: 32px; text-align: center; color: #475569; }
</style>
