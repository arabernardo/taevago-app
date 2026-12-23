<template>
  <ion-page>
    <ion-header>
      <ion-toolbar><ion-title>Profile</ion-title><ion-buttons slot="end"><ion-button router-link="/settings" aria-label="Settings"><ion-icon slot="icon-only" :icon="settingsOutline" /></ion-button></ion-buttons></ion-toolbar>
      <DemoNotice />
      <OfflineBanner />
    </ion-header>

    <ion-content>
      <div v-if="!me" class="empty-state"><ion-spinner name="crescent" /></div>
      <template v-else>
        <div class="head">
          <div class="avatar" aria-hidden="true">{{ displayName ? Array.from(displayName)[0] : '👤' }}</div>
          <h2 v-if="displayName">{{ displayName }}</h2>
          <h2 v-else-if="!offline && !accountError" class="muted" role="status">Loading your name…</h2>
          <h2 v-else class="muted">Name unavailable</h2>
          <p v-if="auth.user?.email_confirmed_at">Verified email</p>
          <p v-if="auth.user?.email" class="account-email">{{ auth.user.email }}</p>
          <p v-if="offline" role="status">Account details may be out of date until you reconnect.</p>
          <p v-else-if="accountError" role="status">Account name unavailable. <button type="button" @click="reloadAccount()">Retry</button></p>
          <p v-if="isMock" class="muted">Local demo contributions only — not shared or synced.</p>
          <p v-else class="muted">Shared database test — points are calculated from accepted contributions.</p>
          <ion-badge color="primary">{{ TRUST_LABEL[me.trustLevel] }}</ion-badge>
          <p class="points">{{ me.points }} <small>{{ isMock ? 'demo points' : 'points' }}</small></p>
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
          <ion-item><ion-label>{{ isMock ? 'Places confirmed' : 'Direct confirmations' }}</ion-label><ion-note slot="end">{{ me.contributions.confirmations }}</ion-note></ion-item>
        </ion-list>
      </template>

    </ion-content>
  </ion-page>
</template>

<script setup lang="ts">
import DemoNotice from '@/components/DemoNotice.vue'
import { useNetwork } from '@/composables/useNetwork'
import OfflineBanner from '@/components/OfflineBanner.vue'
import {
  IonBadge, IonButton, IonButtons, IonIcon, IonCard, IonCardContent, IonContent, IonHeader, IonItem, IonLabel, IonList, IonNote, IonPage,
  IonProgressBar, IonSpinner, IonTitle, IonToolbar,
} from '@ionic/vue'
import { useQuery } from '@tanstack/vue-query'
import { computed } from 'vue'
import { settingsOutline } from 'ionicons/icons'
import { useMe } from '@/composables/queries'
import { TRUST_LABEL } from '@/constants/labels'
import { TRUST_THRESHOLDS } from '@/services/scoring'
import { useAuthStore } from '@/stores/auth'
import { accountProfileQuery } from '@/composables/accountProfile'

import { appEnvironment } from '@/config/environment'
const isMock = appEnvironment.dataSource === 'mock'
const { data: me } = useMe()
const auth = useAuthStore()
const { offline } = useNetwork()
const owner = computed(() => auth.user?.id ?? '')
const { data: account, isError: accountError, refetch: reloadAccount } = useQuery(computed(() => ({
  ...accountProfileQuery(owner.value),
  enabled: !offline.value && auth.coreAllowed && !!owner.value,
})))
const displayName = computed(() => auth.coreAllowed && account.value?.id === owner.value ? account.value.displayName : '')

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

</script>

<style scoped>
.head { text-align: center; padding: 24px 16px 8px; }
.avatar { width: 72px; height: 72px; margin: 0 auto 8px; border-radius: 50%; background: var(--ion-color-primary); color: #fff; font-size: 2rem; font-weight: 700; display: flex; align-items: center; justify-content: center; }
 .account-email { overflow-wrap: anywhere; }
h2 { margin: 0 0 6px; }
.points { font-size: 2rem; font-weight: 800; margin: 8px 0 0; }
.points small { font-size: 0.9rem; font-weight: 400; color: var(--ion-color-medium); }
</style>
