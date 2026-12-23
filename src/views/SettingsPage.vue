<template>
  <ion-page>
    <ion-header><ion-toolbar><ion-buttons slot="start"><ion-back-button default-href="/tabs/profile" /></ion-buttons><ion-title>Settings</ion-title></ion-toolbar><OfflineBanner /></ion-header>
    <ion-content>
      <p class="section-title">Account</p>
      <p v-if="offline" class="confirmation" role="status">Connect to the internet to edit your name or delete your account. Logout removes this browser’s session; server revocation may require connectivity.</p>
      <ion-list inset lines="full">
        <ion-item button :detail="true" :disabled="offline || pending || auth.busy" @click="openEdit">
          <ion-icon slot="start" :icon="personOutline" /><ion-label>Edit display name</ion-label>
        </ion-item>
        <ion-item><ion-icon slot="start" :icon="mailOutline" /><ion-label class="ion-text-wrap"><h3>Email address</h3><p>{{ auth.user?.email }}</p><p v-if="auth.user?.email_confirmed_at">Verified</p></ion-label></ion-item>
      </ion-list>
      <section v-if="action === 'edit'" class="confirmation">
        <h3>Edit display name</h3>
        <form @submit.prevent="saveName">
          <label for="display-name">Display name</label>
          <input id="display-name" v-model="name" autocomplete="nickname" :disabled="pending" />
          <p v-if="actionError" role="alert">{{ actionError }}</p>
          <ion-button expand="block" type="submit" :disabled="offline || pending || auth.busy">Save changes</ion-button>
          <ion-button expand="block" fill="clear" :disabled="pending" @click="clearAction">Cancel</ion-button>
        </form>
      </section>
      <p class="section-title">Account management</p>
      <ion-list inset lines="full">
        <ion-item button :detail="true" :disabled="pending || auth.busy" @click="clearAction(); action = 'logout'"><ion-icon slot="start" :icon="logOutOutline" /><ion-label>Log out</ion-label></ion-item>
        <ion-item button :detail="true" :disabled="offline || pending || auth.busy" @click="clearAction(); action = 'delete'"><ion-icon slot="start" :icon="trashOutline" /><ion-label>Delete account</ion-label></ion-item>
      </ion-list>
        <section v-if="action === 'logout' || action === 'delete'" class="confirmation" aria-label="Confirm account action">
          <h3>{{ action === 'logout' ? 'Log out?' : 'Permanently delete account?' }}</h3>
          <p v-if="action === 'logout' && appEnvironment.dataSource === 'mock'">Your local demo contributions will remain on this browser for your next login.</p>
          <template v-else-if="action === 'delete'">
            <p v-if="appEnvironment.dataSource === 'mock'">This permanently deletes your account and profile, and removes your demo contributions on this browser. Data on other devices and anonymous demo records are not removed.</p>
            <p v-else>This deletes your account, profile, reviews, votes, confirmations and reports from the shared database. Restroom locations may remain without your account ID.</p>
            <p v-if="auth.user?.identities?.some(identity => identity.provider === 'google')">If you signed up with Google and have no Taevago password, sign out, use Forgot password with your verified email to set a Taevago password, then return here. Never enter your Google password.</p>
            <label for="delete-password">Current Taevago password</label>
            <input id="delete-password" v-model="password" type="password" autocomplete="current-password" :disabled="pending" />
            <label for="delete-confirmation">Type DELETE to confirm</label>
            <input id="delete-confirmation" v-model="confirmation" autocomplete="off" :disabled="pending" />
          </template>
          <p v-if="actionError" role="alert">{{ actionError }}</p>
          <ion-button expand="block" :color="action === 'delete' ? 'danger' : 'primary'" :disabled="pending || auth.busy || (action === 'delete' && (offline || !password || confirmation !== 'DELETE'))" @click="confirmAction">{{ pending ? 'Working…' : action === 'delete' ? 'Permanently delete' : 'Confirm logout' }}</ion-button>
          <ion-button expand="block" fill="clear" :disabled="pending" @click="clearAction">Cancel</ion-button>
        </section>
      <template v-if="isModerator">
        <p class="section-title">Moderation</p>
        <ion-list inset lines="full">
          <ion-item button :detail="true" router-link="/moderation"><ion-icon slot="start" :icon="shieldCheckmarkOutline" /><ion-label>Review reports</ion-label></ion-item>
        </ion-list>
      </template>
      <p class="section-title">About</p>
      <ion-list inset lines="full">
        <ion-item button :detail="true" router-link="/privacy"><ion-icon slot="start" :icon="documentTextOutline" /><ion-label>Privacy Policy</ion-label></ion-item>
        <ion-item button :detail="true" router-link="/terms"><ion-icon slot="start" :icon="documentTextOutline" /><ion-label>Terms of Use</ion-label></ion-item>
      </ion-list>
      <template v-if="appEnvironment.allowDevTools">
        <p class="section-title">Dev tools (mock data only)</p>
        <ion-list inset lines="full">
          <ion-item>
            <ion-toggle v-model="settings.useMockLocation">Use mock location (Makati)<p class="muted">Off = real GPS</p></ion-toggle>
          </ion-item>
          <ion-item>
            <ion-toggle v-model="settings.bypassProximity">Skip the 150 m rule<p class="muted">Turn off to test the "too far" error</p></ion-toggle>
          </ion-item>
          <ion-item button :detail="false" @click="reset">
            <ion-label color="danger">Reset my demo data</ion-label>
          </ion-item>
        </ion-list>
      </template>

    </ion-content>
  </ion-page>
</template>
<script setup lang="ts">
import { isDeviceOnline } from '@/services/connectivity'
import { useNetwork } from '@/composables/useNetwork'
import OfflineBanner from '@/components/OfflineBanner.vue'
import { IonPage, IonHeader, IonToolbar, IonTitle, IonButtons, IonBackButton, IonContent, IonList, IonItem, IonLabel, IonIcon, IonButton, IonToggle, onIonViewWillLeave } from '@ionic/vue'
import { personOutline, mailOutline, logOutOutline, trashOutline, shieldCheckmarkOutline, documentTextOutline } from 'ionicons/icons'
import { useIsModerator } from '@/composables/moderation'
import { computed, ref, onBeforeUnmount } from 'vue'
import { useRouter } from 'vue-router'
import { useQueryClient } from '@tanstack/vue-query'
import { useAuthStore } from '@/stores/auth'
import { useSettingsStore } from '@/stores/settings'
import { appEnvironment } from '@/config/environment'
import { resetMockData } from '@/repositories'
import { accountProfileQuery } from '@/composables/accountProfile'
import { updateAccountDisplayName, readAccountProfile, validateDisplayName } from '@/services/profile'
import { showToast } from '@/utils/toast'
import { useUpdateBlocker } from '@/composables/useUpdateGuard'
import { useAndroidPageBack } from '@/composables/useAndroidBack'
const auth = useAuthStore()
const { offline } = useNetwork()
const qc = useQueryClient()
const settings = useSettingsStore()
// Only shown in shared mode; the database rechecks on every moderation call.
const moderatorCheck = useIsModerator()
const isModerator = computed(() => appEnvironment.dataSource === 'supabase' && moderatorCheck.data.value === true)
const name = ref('')
const router = useRouter()
const action = ref<'edit' | 'logout' | 'delete' | null>(null)
const password = ref('')
const confirmation = ref('')
const pending = ref(false)
const actionError = ref('')
function clearAction() { name.value = ''; action.value = null; password.value = ''; confirmation.value = ''; actionError.value = '' }
onIonViewWillLeave(clearAction)
onBeforeUnmount(clearAction)
useAndroidPageBack('/settings', () => {
  if (pending.value || auth.busy) return true
  if (!action.value) return false
  clearAction()
  return true
})
async function confirmAction() {
  if (pending.value || auth.busy || (action.value !== 'logout' && action.value !== 'delete')) return
  const owner = auth.user?.id
  pending.value = true; actionError.value = ''
  try {
    if (action.value === 'delete') {
      if (!isDeviceOnline()) { actionError.value = 'Connect to the internet to delete your account.'; return }
      const result = await auth.deleteAccount(password.value, confirmation.value)
      showToast(result.localCleanupComplete ? 'Account deleted.' : 'Account deleted. Clear this browser’s site data to finish local cleanup.', 'medium')
    } else {
      const result = await auth.logout()
      if (result.localOnly) showToast('Logged out on this device. Server revocation was not confirmed.', 'medium')
    }
    clearAction()
    if (!auth.user || auth.user.id === owner) await router.replace('/welcome')
  } catch { actionError.value = 'Could not complete the request. Check your connection and password, or try again.' }
  finally { pending.value = false; password.value = ''; confirmation.value = '' }
}

useUpdateBlocker(() => !!action.value || pending.value)
async function openEdit() {
  if (pending.value || !auth.canAccessCore() || !isDeviceOnline()) return
  clearAction(); action.value = 'edit'
  const owner = auth.user?.id
  if (!owner) return
  pending.value = true
  try {
    const profile = await readAccountProfile(owner)
    if (action.value === 'edit' && auth.user?.id === owner) name.value = profile.displayName
  } catch { if (action.value === 'edit') actionError.value = 'Could not load display name. Try again.' }
  finally { pending.value = false }
}
async function saveName() {
  if (pending.value || !auth.canAccessCore() || action.value !== 'edit') return
  const owner = auth.user?.id
  if (!owner) return
  actionError.value = validateDisplayName(name.value)
  if (actionError.value) return
  if (!isDeviceOnline()) { actionError.value = 'Connect to the internet to save your name.'; return }
  pending.value = true
  try {
    const profile = await updateAccountDisplayName(owner, name.value)
    if (auth.user?.id !== owner || !auth.canAccessCore()) return
    const { queryKey } = accountProfileQuery(owner)
    // An account read started before the edit must not overwrite the saved name.
    await qc.cancelQueries({ queryKey, exact: true })
    if (auth.user?.id !== owner || !auth.canAccessCore()) return
    qc.setQueryData(queryKey, profile)
    clearAction()
    showToast('Display name updated', 'success')
  } catch { if (action.value === 'edit') actionError.value = 'Could not save display name. Try again.' }
  finally { pending.value = false }
}
async function reset() {
  if (!resetMockData()) return
  await qc.invalidateQueries()
  showToast('Mock data reset', 'medium')
}
</script>
<style scoped>
.account-actions { padding: 16px; }
.confirmation { border: 1px solid #cbd5e1; border-radius: 12px; padding: 12px; overflow-wrap: anywhere; }
.confirmation label { display: block; margin-top: 12px; }
.confirmation input { box-sizing: border-box; width: 100%; min-height: 48px; padding: 10px; border: 1px solid #94a3b8; border-radius: 8px; background: white; color: #172b2b; }

.confirmation { margin: 16px; }
</style>
