<template>
  <ion-page>
    <ion-header>
      <ion-toolbar><ion-title>Profile</ion-title></ion-toolbar>
      <DemoNotice />
      <OfflineBanner />
    </ion-header>

    <ion-content>
      <div v-if="!me" class="empty-state"><ion-spinner name="crescent" /></div>
      <template v-else>
        <div class="head">
          <div class="avatar">{{ displayName[0] }}</div>
          <h2>{{ displayName }}</h2>
          <p v-if="auth.user?.email_confirmed_at">Verified email</p>
          <p v-if="auth.user?.email" class="account-email">{{ auth.user.email }}</p>
          <p v-if="accountError" role="status">Account name unavailable. <button type="button" @click="reloadAccount()">Retry</button></p>
          <p class="muted">Local demo contributions only — not shared or synced.</p>
          <ion-badge color="primary">{{ TRUST_LABEL[me.trustLevel] }}</ion-badge>
          <p class="points">{{ me.points }} <small>demo points</small></p>
        </div>

        <ion-card>
          <ion-card-content>
            <template v-if="nextLevel">
              <p><strong>{{ nextLevel.left }}</strong> more contribution{{ nextLevel.left === 1 ? '' : 's' }} to become {{ TRUST_LABEL[nextLevel.name] }}</p>
              <ion-progress-bar :value="nextLevel.progress" />
            </template>
            <p v-else>You reached the top level. Salamat, Tae Hero! 👑</p>
          </ion-card-content>
        </ion-card>

        <ion-list inset lines="full">
          <ion-item><ion-label>Places added</ion-label><ion-note slot="end">{{ me.contributions.places }}</ion-note></ion-item>
          <ion-item><ion-label>Reviews written</ion-label><ion-note slot="end">{{ me.contributions.reviews }}</ion-note></ion-item>
          <ion-item><ion-label>Places confirmed</ion-label><ion-note slot="end">{{ me.contributions.confirmations }}</ion-note></ion-item>
        </ion-list>
      </template>

      <section class="account-actions">
        <h2>Account settings</h2>
        <ion-button expand="block" fill="outline" :disabled="auth.busy" @click="action = 'logout'">Log out</ion-button>
        <ion-button expand="block" fill="outline" color="danger" :disabled="auth.busy" @click="action = 'delete'">Delete account</ion-button>
        <section v-if="action" class="confirmation" aria-label="Confirm account action">
          <h3>{{ action === 'logout' ? 'Log out?' : 'Permanently delete account?' }}</h3>
          <p v-if="action === 'logout'">Your local demo contributions will remain on this browser for your next login.</p>
          <template v-else>
            <p>This permanently deletes your account and profile, and removes your demo contributions on this browser. Data on other devices and anonymous demo records are not removed.</p>
            <p v-if="auth.user?.identities?.some(identity => identity.provider === 'google')">If you signed up with Google and have no Taevago password, sign out, use Forgot password with your verified email to set a Taevago password, then return here. Never enter your Google password.</p>
            <label for="delete-password">Current Taevago password</label>
            <input id="delete-password" v-model="password" type="password" autocomplete="current-password" :disabled="pending" />
            <label for="delete-confirmation">Type DELETE to confirm</label>
            <input id="delete-confirmation" v-model="confirmation" autocomplete="off" :disabled="pending" />
          </template>
          <p v-if="actionError" role="alert">{{ actionError }}</p>
          <ion-button expand="block" :color="action === 'delete' ? 'danger' : 'primary'" :disabled="pending || auth.busy || (action === 'delete' && (!password || confirmation !== 'DELETE'))" @click="confirmAction">{{ pending ? 'Working…' : action === 'delete' ? 'Permanently delete' : 'Confirm logout' }}</ion-button>
          <ion-button expand="block" fill="clear" :disabled="pending" @click="clearAction">Cancel</ion-button>
        </section>
      </section>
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
import DemoNotice from '@/components/DemoNotice.vue'
import OfflineBanner from '@/components/OfflineBanner.vue'
import {
  IonBadge, IonButton, IonCard, IonCardContent, IonContent, IonHeader, IonItem, IonLabel, IonList, IonNote, IonPage,
  IonProgressBar, IonSpinner, IonTitle, IonToggle, IonToolbar, onIonViewWillLeave,
} from '@ionic/vue'
import { useQuery, useQueryClient } from '@tanstack/vue-query'
import { computed, ref, onBeforeUnmount } from 'vue'
import { useRouter } from 'vue-router'
import { useMe } from '@/composables/queries'
import { TRUST_LABEL } from '@/constants/labels'
import { appEnvironment } from '@/config/environment'
import { resetMockData } from '@/repositories'
import { TRUST_THRESHOLDS } from '@/services/scoring'
import { useAuthStore } from '@/stores/auth'
import { readAccountProfile } from '@/services/profile'
import { useSettingsStore } from '@/stores/settings'
import { showToast } from '@/utils/toast'

const settings = useSettingsStore()
const qc = useQueryClient()
const { data: me } = useMe()
const auth = useAuthStore()
const router = useRouter()
const action = ref<'logout' | 'delete' | null>(null)
const password = ref('')
const confirmation = ref('')
const pending = ref(false)
const actionError = ref('')
function clearAction() { action.value = null; password.value = ''; confirmation.value = ''; actionError.value = '' }
onIonViewWillLeave(clearAction)
onBeforeUnmount(clearAction)
async function confirmAction() {
  if (pending.value || auth.busy || !action.value) return
  const owner = auth.user?.id
  pending.value = true; actionError.value = ''
  try {
    if (action.value === 'delete') {
      const result = await auth.deleteAccount(password.value, confirmation.value)
      showToast(result.localCleanupComplete ? 'Account deleted.' : 'Account deleted. Clear this browser’s site data to finish local cleanup.', 'medium')
    } else await auth.logout()
    clearAction()
    if (!auth.user || auth.user.id === owner) await router.replace('/welcome')
  } catch { actionError.value = 'Could not complete the request. Check your connection and password, or try again.' }
  finally { pending.value = false; password.value = ''; confirmation.value = '' }
}
const owner = computed(() => auth.user?.id ?? '')
const { data: account, isError: accountError, refetch: reloadAccount } = useQuery({
  queryKey: computed(() => ['account-profile', owner.value] as const),
  queryFn: ({ queryKey: [, id] }) => readAccountProfile(id),
  enabled: computed(() => auth.coreAllowed && !!owner.value), networkMode: 'online', retry: false,
})
const displayName = computed(() => account.value?.id === owner.value ? account.value.displayName : 'Tae Hero')

const nextLevel = computed(() => {
  if (!me.value) return null
  const c = me.value.contributions
  const total = c.places + c.reviews + c.confirmations
  if (total < TRUST_THRESHOLDS.regular) return { name: 'regular' as const, left: TRUST_THRESHOLDS.regular - total, progress: total / TRUST_THRESHOLDS.regular }
  if (total < TRUST_THRESHOLDS.tae_hero) {
    const span = TRUST_THRESHOLDS.tae_hero - TRUST_THRESHOLDS.regular
    return { name: 'tae_hero' as const, left: TRUST_THRESHOLDS.tae_hero - total, progress: (total - TRUST_THRESHOLDS.regular) / span }
  }
  return null
})

async function reset() {
  if (!resetMockData()) return
  await qc.invalidateQueries()
  showToast('Mock data reset', 'medium')
}
</script>

<style scoped>
.head { text-align: center; padding: 24px 16px 8px; }
.avatar { width: 72px; height: 72px; margin: 0 auto 8px; border-radius: 50%; background: var(--ion-color-primary); color: #fff; font-size: 2rem; font-weight: 700; display: flex; align-items: center; justify-content: center; }
 .account-email { overflow-wrap: anywhere; }
h2 { margin: 0 0 6px; }
.points { font-size: 2rem; font-weight: 800; margin: 8px 0 0; }
.points small { font-size: 0.9rem; font-weight: 400; color: var(--ion-color-medium); }
.account-actions { padding: 16px; }
.confirmation { border: 1px solid #cbd5e1; border-radius: 12px; padding: 12px; overflow-wrap: anywhere; }
.confirmation label { display: block; margin-top: 12px; }
.confirmation input { box-sizing: border-box; width: 100%; min-height: 48px; padding: 10px; border: 1px solid #94a3b8; border-radius: 8px; background: white; color: #172b2b; }
</style>
