<template>
  <div role="status" aria-live="polite">
    <p v-if="offline" class="offline-banner">
      <strong>Offline.</strong> Local sample data only. Street maps and directions may be unavailable.
      Demo changes stay on this device. Access ends when your session expires; account updates need internet.
    </p>
  </div>
</template>

<script setup lang="ts">
import { useNetwork } from '@/composables/useNetwork'

const { offline } = useNetwork()
</script>

<style scoped>
.offline-banner {
  margin: 0;
  padding: 6px 12px;
  background: #e8edf1;
  color: #263b48;
  font-size: 0.75rem;
  line-height: 1.35;
  text-align: center;
  overflow-wrap: anywhere;
}
</style>
