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
  IonBadge, IonCard, IonCardContent, IonContent, IonHeader, IonItem, IonLabel, IonList, IonNote, IonPage,
  IonProgressBar, IonSpinner, IonTitle, IonToggle, IonToolbar,
} from '@ionic/vue'
import { useQuery, useQueryClient } from '@tanstack/vue-query'
import { computed } from 'vue'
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
</style>
