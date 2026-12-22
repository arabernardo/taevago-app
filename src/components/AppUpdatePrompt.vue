<template>
  <aside v-if="visible" class="update-prompt" aria-label="App update">
    <div role="status" aria-live="polite">
      <strong>{{ applying ? 'Updating Taevago…' : 'Update available' }}</strong>
      <p v-if="applying">Please wait while the new version starts.</p>
      <p v-else-if="reloadRequired">The new version is ready. Refresh when you are done.</p>
      <p v-else>A new version of Taevago is ready.</p>
      <p v-if="error" class="update-error">{{ error }}</p>
    </div>
    <div v-if="!applying" class="update-actions">
      <button type="button" class="later" @click="emit('later')">Later</button>
      <button type="button" class="update" @click="emit('update')">Update now</button>
    </div>
  </aside>
</template>

<script setup lang="ts">
defineProps<{ visible: boolean; applying: boolean; reloadRequired: boolean; error: string }>()
const emit = defineEmits<{ later: []; update: [] }>()
</script>

<style scoped>
.update-prompt {
  position: absolute;
  z-index: 100;
  top: calc(var(--ion-safe-area-top, 0px) + 8px);
  left: 50%;
  transform: translateX(-50%);
  width: calc(100% - 24px);
  max-width: 420px;
  box-sizing: border-box;
  padding: 12px;
  background: var(--ion-background-color, #fff);
  color: var(--ion-text-color, #172b2b);
  border: 1px solid #cbd5d1;
  border-radius: 12px;
  box-shadow: 0 4px 18px #14312b29;
  overflow-wrap: anywhere;
}
.update-prompt strong { font-size: 0.95rem; }
.update-prompt p { margin: 4px 0; font-size: 0.8rem; line-height: 1.35; }
.update-error { color: var(--ion-color-danger-shade, #b42318); }
.update-actions { display: flex; flex-wrap: wrap; gap: 8px; justify-content: flex-end; margin-top: 8px; }
.update-actions button {
  min-height: 44px;
  padding: 8px 14px;
  border-radius: 8px;
  font-weight: 600;
  font-size: 0.875rem;
}
.update-actions .later { background: transparent; color: var(--ion-text-color, #172b2b); border: 1px solid #cbd5d1; }
.update-actions .update { background: #087c6d; color: #fff; }
.update-actions button:focus-visible { outline: 2px solid var(--ion-color-primary, #0f9d8a); outline-offset: 2px; }
@media (orientation: landscape) and (max-height: 500px) {
  .update-prompt { display: flex; align-items: center; gap: 8px; max-width: 580px; }
  .update-actions { flex: 0 0 auto; margin-top: 0; }
}
</style>
