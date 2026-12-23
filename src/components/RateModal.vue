<template>
  <ion-modal :is-open="open" @didDismiss="emit('close')">
    <ion-header>
      <ion-toolbar>
        <ion-buttons slot="start"><ion-button @click="emit('close')">Cancel</ion-button></ion-buttons>
        <ion-title>Rate this CR</ion-title>
        <ion-buttons slot="end">
          <ion-button strong :disabled="stars === 0 || !!loc.contributionIssue || mutation.isPending.value" @click="mutation.mutate(requireRepositoryAccess())">Submit</ion-button>
        </ion-buttons>
      </ion-toolbar>
    </ion-header>
    <ion-content class="ion-padding">
      <h2 class="name">{{ place.name }}</h2>
      <LocationNotice :message="loc.contributionIssue" />

      <p class="section-title" style="margin-left: 0">How clean was it?</p>
      <div class="center"><StarRating v-model="stars" :size="42" /></div>

      <p class="section-title" style="margin-left: 0">What did it have? (tap all that apply)</p>
      <FeatureChips v-model="selected" />

      <p class="section-title" style="margin-left: 0">Quick tip (optional)</p>
      <ion-textarea v-model="comment" :counter="true" :maxlength="200" placeholder='e.g. "Ask the cashier for the key"' fill="outline" :auto-grow="true" />

      <p class="muted note">Photo upload (entrance or signage only) comes later, together with moderation.</p>
    </ion-content>
  </ion-modal>
</template>

<script setup lang="ts">
import { IonButton, IonButtons, IonContent, IonHeader, IonModal, IonTextarea, IonTitle, IonToolbar } from '@ionic/vue'
import { useMutation, useQueryClient } from '@tanstack/vue-query'
import { ref, watch } from 'vue'
import { reviewRepo } from '@/repositories'
import { assertRepositoryOwner, requireRepositoryAccess } from '@/repositories/access'
import { errorMessage } from '@/services/errors'
import { useLocationStore } from '@/stores/location'
import type { FeatureKey, PlaceDetailView } from '@/types'
import LocationNotice from './LocationNotice.vue'
import { showToast } from '@/utils/toast'
import { useUpdateBlocker } from '@/composables/useUpdateGuard'
import FeatureChips from './FeatureChips.vue'
import StarRating from './StarRating.vue'

const props = defineProps<{ open: boolean; place: PlaceDetailView }>()
const emit = defineEmits<{ close: [] }>()

const loc = useLocationStore()
const qc = useQueryClient()
const stars = ref(0)
const selected = ref<FeatureKey[]>([])
const comment = ref('')

watch(() => props.open, (v) => {
  if (v) {
    stars.value = 0
    selected.value = []
    comment.value = ''
    void loc.refresh()
  }
})

const mutation = useMutation({
  mutationFn: async (owner: string | undefined) => {
    assertRepositoryOwner(owner)
    const input = {
      placeId: props.place.id,
      stars: stars.value,
      comment: comment.value,
      featureVotes: Object.fromEntries(selected.value.map((k) => [k, true])),
    }
    await loc.refresh()
    assertRepositoryOwner(owner)
    return reviewRepo.create(
      input,
      loc.requireContributionPosition(),
    )
  },
  onSuccess: async () => {
    await Promise.all([qc.invalidateQueries({ queryKey: ['places'] }), qc.invalidateQueries({ queryKey: ['reviews'] }), qc.invalidateQueries({ queryKey: ['me'] })])
    emit('close')
    showToast('Thanks, Tae Hero! 🚽 +10 points', 'success')
  },
  onError: (e) => showToast(errorMessage(e), 'danger'),
})
// Protect both the visible editor and any submission still in progress
// after the modal has been dismissed.
useUpdateBlocker(() => props.open || mutation.isPending.value)
</script>

<style scoped>
.name { margin: 0; font-size: 1.2rem; }
.center { text-align: center; }
.note { font-size: 0.8rem; margin-top: 20px; }
</style>
