<template>
  <p v-if="appEnvironment.dataSource === 'supabase'" class="demo-notice">
    Shared database preview · Read-only until contribution security checks are complete. Not for real navigation.
  </p>
  <p v-else-if="appEnvironment.mode === 'demo'" class="demo-notice">
    Demo · Sample restroom data. Added CRs stay on this account and device; not shared. Do not use for real navigation.
  </p>
</template>

<script setup lang="ts">
import { appEnvironment } from '@/config/environment'
</script>

<style scoped>
.demo-notice {
  margin: 0;
  padding: 6px 12px;
  background: #fff3cf;
  color: #593c00;
  font-size: 0.75rem;
  line-height: 1.35;
  text-align: center;
  overflow-wrap: anywhere;
}
</style>
