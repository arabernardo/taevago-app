<template>
  <ion-modal :is-open="open" @didDismiss="emit('close')">
    <ion-header>
      <ion-toolbar>
        <ion-buttons slot="start"><ion-button @click="emit('close')">Cancel</ion-button></ion-buttons>
        <ion-title>Report</ion-title>
        <ion-buttons slot="end">
          <ion-button strong :disabled="!canSubmit || mutation.isPending.value" @click="submitReport">Send</ion-button>
        </ion-buttons>
      </ion-toolbar>
    </ion-header>
    <ion-content class="ion-padding" :scroll-y="true" :scroll-x="false">
      <p class="muted">Reports go to the moderation queue. Thank you for keeping the map honest.</p>
      <ion-radio-group v-model="reason">
        <ion-item v-for="r in REPORT_REASONS" :key="r" lines="none">
          <ion-radio
            :value="r"
            label-placement="end"
            justify="start"
          >
            {{ REPORT_REASON_LABEL[r] }}
          </ion-radio>
        </ion-item>
      </ion-radio-group>
      <ion-textarea v-model="note" class="note" :label="isDetailsRequired ? 'Specific reason (required)' : 'Details (optional)'"
        :required="isDetailsRequired"
        :helper-text="isDetailsRequired ? 'Please describe the problem.' : undefined"
        :counter="true" label-placement="floating" fill="outline" :maxlength="200" :auto-grow="true" />
    </ion-content>
  </ion-modal>
</template>

<script setup lang="ts">
import {
  IonButton, IonButtons, IonContent, IonHeader, IonItem, IonModal, IonRadio, IonRadioGroup, IonTextarea, IonTitle, IonToolbar,
} from '@ionic/vue'
import { useMutation } from '@tanstack/vue-query'
import { computed, ref, watch } from 'vue'
import { REPORT_REASON_LABEL } from '@/constants/labels'
import { reportRepo } from '@/repositories'
import { assertRepositoryOwner, requireRepositoryAccess } from '@/repositories/access'
import { errorMessage } from '@/services/errors'
import { REPORT_REASONS, type ReportReason } from '@/types'
import { showToast } from '@/utils/toast'
import { useUpdateBlocker } from '@/composables/useUpdateGuard'

const props = defineProps<{ open: boolean; placeId: string; initialReason?: ReportReason }>()
const emit = defineEmits<{ close: [] }>()

const reason = ref<ReportReason | undefined>(props.initialReason)
const note = ref('')
const isDetailsRequired = computed(() => reason.value === 'other')
const canSubmit = computed(() => Boolean(reason.value) && (!isDetailsRequired.value || note.value.trim().length > 0))

function submitReport() {
  if (!canSubmit.value || mutation.isPending.value) return
  mutation.mutate(requireRepositoryAccess())
}
watch(() => props.open, (v) => {
  if (v) {
    reason.value = props.initialReason
    note.value = ''
  }
})

const mutation = useMutation({
  mutationFn: (owner: string | undefined) => {
    assertRepositoryOwner(owner)
    return reportRepo.create({ targetType: 'place', targetId: props.placeId, reason: reason.value!, note: note.value.trim() || undefined })
  },
  onSuccess: () => {
    emit('close')
    showToast('Report sent. Salamat!', 'success')
  },
  onError: (e) => showToast(errorMessage(e), 'danger'),
})
// Protect both the visible editor and any submission still in progress
// after the modal has been dismissed.
useUpdateBlocker(() => props.open || mutation.isPending.value)
</script>

<style scoped>
.note {
  margin-top: 16px;
}

ion-radio {
  width: 100%;
  white-space: normal;
}

ion-radio::part(label) {
  white-space: normal;
  overflow-wrap: anywhere;
}

.muted {
  overflow-wrap: anywhere;
}
</style>
