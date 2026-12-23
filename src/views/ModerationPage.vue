<template>
  <ion-page>
    <ion-header>
      <ion-toolbar>
        <ion-buttons slot="start"><ion-back-button default-href="/settings" /></ion-buttons>
        <ion-title>Moderation</ion-title>
      </ion-toolbar>
      <OfflineBanner />
    </ion-header>
    <ion-content>
      <ion-refresher slot="fixed" :disabled="!isModerator" @ionRefresh="refresh($event)"><ion-refresher-content /></ion-refresher>

      <p v-if="moderatorCheck.isPending.value" class="pad muted" role="status">Checking moderator access…</p>
      <p v-else-if="moderatorCheck.isError.value" class="pad" role="alert">
        Could not check moderator access. <ion-button size="small" fill="clear" @click="moderatorCheck.refetch()">Retry</ion-button>
      </p>
      <p v-else-if="!isModerator" class="pad" role="status">This account is not a moderator.</p>

      <template v-else>
        <p class="pad muted">Open reports, oldest first. Reporter identities are not shown. Every action is logged.</p>
        <p v-if="queue.isPending.value" class="pad muted" role="status">Loading reports…</p>
        <p v-else-if="queue.isError.value" class="pad" role="alert">
          {{ errorMessage(queue.error.value) }} <ion-button size="small" fill="clear" @click="queue.refetch()">Retry</ion-button>
        </p>
        <p v-else-if="!queue.data.value?.length" class="pad" role="status">No open reports. 🎉</p>

        <ion-card v-for="item in queue.data.value" :key="item.id">
          <ion-card-header>
            <ion-card-subtitle>{{ item.targetType === 'review' ? 'Review report' : 'Restroom report' }} · {{ formatDate(item.createdAt) }}</ion-card-subtitle>
            <ion-card-title>{{ REPORT_REASON_LABEL[item.reason] }}</ion-card-title>
          </ion-card-header>
          <ion-card-content>
            <p v-if="item.note" class="quote">“{{ item.note }}”</p>
            <p>
              <strong>{{ item.place.name }}</strong>
              <ion-badge :color="STATUS_COLOR[item.place.status]" class="badge">{{ STATUS_LABEL[item.place.status] }}</ion-badge>
            </p>
            <p v-if="item.openReportsOnTarget > 1" class="muted">{{ item.openReportsOnTarget }} open reports on this {{ item.targetType === 'review' ? 'review' : 'restroom' }}</p>
            <div v-if="item.review" class="review">
              <p>{{ '★'.repeat(item.review.stars) }}{{ '☆'.repeat(5 - item.review.stars) }} · {{ formatDate(item.review.createdAt) }}</p>
              <p v-if="item.review.comment" class="quote">“{{ item.review.comment }}”</p>
            </div>

            <div class="actions">
              <template v-if="item.targetType === 'review' && item.review">
                <ion-button size="small" color="danger" :disabled="busy" @click="ask(item.id, { kind: 'remove-review', reviewId: item.review.id })">Remove review</ion-button>
              </template>
              <template v-else>
                <ion-button v-if="item.place.storedStatus !== 'hidden'" size="small" color="danger" :disabled="busy"
                  @click="ask(item.id, { kind: 'place-status', placeId: item.place.id, status: 'hidden' })">Hide restroom</ion-button>
                <ion-button v-if="item.place.storedStatus !== 'closed'" size="small" color="warning" :disabled="busy"
                  @click="ask(item.id, { kind: 'place-status', placeId: item.place.id, status: 'closed' })">Mark closed</ion-button>
                <ion-button v-if="item.place.storedStatus !== 'pending'" size="small" :disabled="busy"
                  @click="ask(item.id, { kind: 'place-status', placeId: item.place.id, status: 'pending' })">Restore</ion-button>
              </template>
              <ion-button size="small" fill="outline" :disabled="busy" @click="ask(item.id, { kind: 'close-report', reportId: item.id, outcome: 'resolved' })">Mark handled</ion-button>
              <ion-button size="small" fill="clear" :disabled="busy" @click="ask(item.id, { kind: 'close-report', reportId: item.id, outcome: 'dismissed' })">Dismiss</ion-button>
            </div>

            <section v-if="pending?.itemId === item.id" class="confirm" aria-label="Confirm moderation action">
              <p><strong>{{ describe(pending.action) }}</strong></p>
              <label :for="`note-${item.id}`">Note for the log (optional)</label>
              <input :id="`note-${item.id}`" v-model="note" maxlength="200" :disabled="busy" />
              <div class="actions">
                <ion-button size="small" :disabled="busy || offline" @click="run()">Confirm</ion-button>
                <ion-button size="small" fill="clear" :disabled="busy" @click="cancel()">Cancel</ion-button>
              </div>
            </section>
          </ion-card-content>
        </ion-card>

        <p class="section-title pad">Hidden or closed restrooms</p>
        <p v-if="places.isPending.value" class="pad muted" role="status">Loading…</p>
        <p v-else-if="places.isError.value" class="pad" role="alert">
          {{ errorMessage(places.error.value) }} <ion-button size="small" fill="clear" @click="places.refetch()">Retry</ion-button>
        </p>
        <p v-else-if="!places.data.value?.length" class="pad muted" role="status">None.</p>
        <ion-card v-for="place in places.data.value" :key="`place-${place.id}`">
          <ion-card-content>
            <p>
              <strong>{{ place.name }}</strong>
              <ion-badge :color="STATUS_COLOR[place.storedStatus]" class="badge">{{ STATUS_LABEL[place.storedStatus] }}</ion-badge>
            </p>
            <p class="muted">Changed {{ formatDate(place.changedAt) }}<template v-if="place.note"> · “{{ place.note }}”</template></p>
            <div class="actions">
              <ion-button size="small" :disabled="busy" @click="ask(`place-${place.id}`, { kind: 'place-status', placeId: place.id, status: 'pending' })">Restore</ion-button>
              <ion-button v-if="place.storedStatus === 'closed'" size="small" color="danger" fill="outline" :disabled="busy"
                @click="ask(`place-${place.id}`, { kind: 'place-status', placeId: place.id, status: 'hidden' })">Hide</ion-button>
            </div>
            <section v-if="pending?.itemId === `place-${place.id}`" class="confirm" aria-label="Confirm moderation action">
              <p><strong>{{ describe(pending.action) }}</strong></p>
              <label :for="`note-place-${place.id}`">Note for the log (optional)</label>
              <input :id="`note-place-${place.id}`" v-model="note" maxlength="200" :disabled="busy" />
              <div class="actions">
                <ion-button size="small" :disabled="busy || offline" @click="run()">Confirm</ion-button>
                <ion-button size="small" fill="clear" :disabled="busy" @click="cancel()">Cancel</ion-button>
              </div>
            </section>
          </ion-card-content>
        </ion-card>
      </template>
    </ion-content>
  </ion-page>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import {
  IonPage, IonHeader, IonToolbar, IonTitle, IonButtons, IonBackButton, IonContent, IonButton, IonCard, IonCardHeader,
  IonCardTitle, IonCardSubtitle, IonCardContent, IonBadge, IonRefresher, IonRefresherContent, onIonViewWillLeave,
} from '@ionic/vue'
import OfflineBanner from '@/components/OfflineBanner.vue'
import { REPORT_REASON_LABEL } from '@/constants/labels'
import { useNetwork } from '@/composables/useNetwork'
import { currentOwner, useIsModerator, useModeratedPlaces, useModerationAction, useModerationQueue, type ModerationAction } from '@/composables/moderation'
import { errorMessage } from '@/services/errors'
import { showToast } from '@/utils/toast'
import type { PlaceStatus } from '@/types'

const STATUS_LABEL: Record<PlaceStatus, string> = { pending: 'Unverified', live: 'Live', closed: 'Closed', hidden: 'Hidden' }
const STATUS_COLOR: Record<PlaceStatus, string> = { pending: 'warning', live: 'success', closed: 'medium', hidden: 'danger' }

const { offline } = useNetwork()
const moderatorCheck = useIsModerator()
const isModerator = computed(() => moderatorCheck.data.value === true)
const queue = useModerationQueue(() => isModerator.value)
const places = useModeratedPlaces(() => isModerator.value)
const mutation = useModerationAction()
const busy = computed(() => mutation.isPending.value)

const pending = ref<{ itemId: string; action: ModerationAction } | null>(null)
const note = ref('')
function ask(itemId: string, action: ModerationAction) {
  pending.value = { itemId, action }
  note.value = ''
}
function cancel() {
  pending.value = null
  note.value = ''
}
onIonViewWillLeave(cancel)

function describe(action: ModerationAction): string {
  switch (action.kind) {
    case 'remove-review': return 'Permanently remove this review? Its reports are closed with it.'
    case 'place-status':
      return action.status === 'hidden' ? 'Hide this restroom from everyone? Its open reports are marked handled.'
        : action.status === 'closed' ? 'Mark this restroom as closed? Its open reports are marked handled.'
          : 'Restore this restroom (Unverified until it has 2 confirmations)? Its open reports are marked handled.'
    case 'close-report': return action.outcome === 'resolved' ? 'Mark this report as handled without changing the restroom?' : 'Dismiss this report as not valid?'
  }
}

function run() {
  const target = pending.value
  if (!target || busy.value) return
  mutation.mutate({ action: target.action, note: note.value, owner: currentOwner() }, {
    onSuccess: () => { cancel(); showToast('Moderation action saved.', 'success') },
    onError: e => showToast(errorMessage(e), 'danger'),
  })
}

async function refresh(event: CustomEvent) {
  try { await Promise.all([moderatorCheck.refetch(), queue.refetch(), places.refetch()]) } finally { (event.target as HTMLIonRefresherElement).complete() }
}

const formatDate = (iso: string) => new Date(iso).toLocaleString('en-PH', { dateStyle: 'medium', timeStyle: 'short' })
</script>

<style scoped>
.pad { padding: 0 16px; }
.section-title { margin-top: 20px; font-weight: 600; }
.quote { font-style: italic; overflow-wrap: anywhere; }
.badge { margin-left: 8px; vertical-align: middle; }
.review { margin: 8px 0; padding: 8px; border-left: 3px solid var(--ion-color-medium); }
.actions { display: flex; flex-wrap: wrap; gap: 4px; margin-top: 8px; }
.actions ion-button { min-height: 44px; margin: 0; }
.confirm { margin-top: 12px; padding: 12px; border-radius: 8px; background: var(--ion-color-light); }
.confirm input { width: 100%; min-height: 44px; margin-top: 4px; box-sizing: border-box; }
</style>
