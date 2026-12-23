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
import { ref, onMounted, onUnmounted, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useIsMutating, useQueryClient } from '@tanstack/vue-query'
import AppUpdatePrompt from '@/components/AppUpdatePrompt.vue'
import { usePWA } from '@/composables/usePWA'
import { useAndroidBack } from '@/composables/useAndroidBack'
import { useAndroidKeyboard } from '@/composables/useAndroidKeyboard'
import { useNativeNetwork } from '@/composables/useNativeNetwork'
import { nativeConnected, isDeviceOnline } from '@/services/connectivity'
import { useNativeApp } from '@/composables/useNativeApp'
import { hasUpdateBlockers } from '@/composables/useUpdateGuard'
import { isAuthPreviewRoute } from '@/config/authRoutes'
import { useAuthStore } from '@/stores/auth'
import { canOfferAppUpdate } from '@/config/updatePolicy'
import { safeReturnPath } from '@/config/authAccess'
import { useLocationStore } from '@/stores/location'
import { clearMockMemory } from '@/repositories/mock/db'
import { useFiltersStore } from '@/stores/filters'
import { useSettingsStore } from '@/stores/settings'
import { accountProfileQuery } from '@/composables/accountProfile'

useSettingsStore() // applies only allowed developer settings to the mock layer
const location = useLocationStore()
const filters = useFiltersStore()
const route = useRoute()
const router = useRouter()
const auth = useAuthStore()
useAndroidBack(auth)
useAndroidKeyboard()
// Keep public callbacks mounted when a new session becomes eligible.
 // Invalidate cached pages only when an existing account loses access or changes.
const outletKey = ref(0)
const canUseLocation = () => auth.canAccessCore() && !isAuthPreviewRoute(route.path)
const { refresh: refreshNetwork } = useNativeNetwork(() => { void auth.reconnectSession() })
const { isForeground } = useNativeApp({
  reconcileSession: async () => { await refreshNetwork(); await auth.reconcileSession() },
  canUseLocation,
  refreshLocation: () => location.refresh(false),
})
const canEnsureLocation = () => isForeground() && canUseLocation()
const queryClient = useQueryClient()
const pendingMutations = useIsMutating()
// Do not interrupt emergency use, the Add CR screen, cached unsaved drafts,
// open contribution dialogs, or any local/server mutation.
const { showPrompt, applying, reloadRequired, error: updateError, later, updateNow } = usePWA(() => canOfferAppUpdate({
  path: route.path, coreAllowed: auth.coreAllowed, authBusy: auth.busy,
  sessionChecking: auth.sessionChecking, hasBlockers: hasUpdateBlockers.value,
  pendingMutations: Math.max(pendingMutations.value, queryClient.isMutating()),
}))
function onOnline() { if (nativeConnected.value === null) void auth.reconnectSession() }
function onStorage(event: StorageEvent) {
  if (event.key === 'taevago.recovery.pending' || event.key?.startsWith('taevago.deleted.') || event.key === null) void auth.reconcileSession()
}
onMounted(() => {
  if (canEnsureLocation()) void location.ensure()
  window.addEventListener('online', onOnline)
  window.addEventListener('storage', onStorage)
})
watch([() => auth.coreAllowed, () => auth.user?.id], ([allowed, id], [wasAllowed, oldId]) => {
  if (oldId && ((wasAllowed && !allowed) || id !== oldId)) outletKey.value++
  if ((wasAllowed && !allowed) || id !== oldId) {
    clearMockMemory()
    filters.reset()
    location.clear()
    void queryClient.cancelQueries()
    queryClient.clear()
  }
  if (!allowed && !isAuthPreviewRoute(route.path)) {
    void router.replace(auth.status === 'signed-out' ? '/welcome' : { path: '/login', query: { returnTo: safeReturnPath(route.path) } })
  }
  if (canEnsureLocation()) void location.ensure()
}, { flush: 'pre' })
// Start loading the name as soon as an eligible session exists, without
// delaying Explore. Run after the account-change cache cleanup above.
watch([() => auth.coreAllowed, () => auth.user?.id], ([allowed, id]) => {
  if (allowed && id && isDeviceOnline()) void queryClient.prefetchQuery(accountProfileQuery(id))
}, { immediate: true })
watch(() => route.path, () => { if (canEnsureLocation()) void location.ensure() })
onUnmounted(() => {
  window.removeEventListener('online', onOnline)
  window.removeEventListener('storage', onStorage)
})
</script>

<style scoped>
.auth-loading { padding: 32px; text-align: center; color: #475569; }
</style>
