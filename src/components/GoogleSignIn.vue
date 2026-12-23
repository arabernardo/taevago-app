<template>
  <section class="google">
    <p class="muted">or</p>
    <label class="ack"><input v-model="ack" type="checkbox" :disabled="pending || disabled" /> I understand this is a development preview. Use a test account.</label>
    <button type="button" :disabled="!ack || pending || disabled || auth.busy" @click="start">
      {{ pending ? 'Opening Google…' : 'Continue with Google' }}
    </button>
    <p v-if="failure" role="alert">{{ failure }}</p>
  </section>
</template>
<script setup lang="ts">
import { isDeviceOnline } from '@/services/connectivity'
import { ref, onBeforeUnmount } from 'vue'
import { onIonViewWillLeave } from '@ionic/vue'
import { useRoute } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import { clearGoogleAttempt } from '@/config/googleAuth'
const props = defineProps<{ disabled?: boolean }>()
const auth = useAuthStore()
const route = useRoute()
const ack = ref(false)
const pending = ref(false)
const failure = ref('')
let generation = 0
function clear() { generation++; ack.value = false; failure.value = '' }
onIonViewWillLeave(clear)
onBeforeUnmount(clear)
async function start() {
  if (!ack.value || pending.value || props.disabled || auth.busy) return
  failure.value = ''
  if (!isDeviceOnline()) { failure.value = 'Connect to the internet to continue with Google.'; return }
  const attempt = generation
  pending.value = true
  try {
    const url = await auth.startGoogleSignIn(route.query.returnTo)
    if (generation !== attempt) { clearGoogleAttempt(); return }
    window.location.assign(url)
  } catch { if (generation === attempt) failure.value = 'Could not open Google sign-in. Try again.' }
  finally { pending.value = false }
}
</script>
<style scoped>
.google { margin: 20px 0; }
.muted { text-align: center; color: #475569; }
.ack { display: flex; align-items: center; gap: 10px; min-height: 44px; font-size: .85rem; color: #475569; }
.ack input { width: 20px; height: 20px; flex-shrink: 0; }
button { width: 100%; min-height: 48px; border: 1px solid #94a3b8; border-radius: 10px; background: white; color: #172b2b; font: inherit; font-weight: 700; }
button:disabled { opacity: .65; }
button:focus-visible { outline: 3px solid #087c6d; outline-offset: 2px; }
[role=alert] { color: #a52127; }
</style>
