<template>
  <ion-page><ion-content :fullscreen="true"><main class="recovery">
    <router-link to="/login">← Back to login</router-link>
    <h1>Forgot password?</h1>
    <p>Enter your email to request a password reset link.</p>
    <form novalidate @submit.prevent="submit">
      <label for="reset-email">Email address</label>
      <input id="reset-email" v-model="email" type="email" autocomplete="email" required :disabled="pending || auth.busy" />
      <button type="submit" :disabled="pending || auth.busy || seconds > 0">{{ pending ? 'Sending…' : seconds ? 'Try again in ' + seconds + 's' : 'Send reset link' }}</button>
    </form>
    <p v-if="sent" role="status">If an eligible account exists, a reset email may be sent. Check your inbox and spam folder. Open the link in this same browser and origin.</p>
    <p v-if="error" role="alert" class="error">{{ error }}</p>
  </main></ion-content></ion-page>
</template>
<script setup lang="ts">
import { isDeviceOnline } from '@/services/connectivity'
import { IonPage, IonContent, onIonViewWillLeave } from '@ionic/vue'
import { computed, ref, onMounted, onBeforeUnmount } from 'vue'
import { RouterLink } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import { remainingCooldown } from '@/config/verification'
const auth = useAuthStore()
const email = ref('')
const pending = ref(false)
const sent = ref(false)
const error = ref('')
const now = ref(Date.now())
const seconds = computed(() => remainingCooldown(auth.resetCooldownUntil, now.value))
let timer: ReturnType<typeof setInterval> | undefined
let generation = 0
function clear() { generation++; email.value = ''; sent.value = false; error.value = '' }
onMounted(() => { timer = setInterval(() => { now.value = Date.now() }, 1000) })
onIonViewWillLeave(clear)
onBeforeUnmount(() => { clear(); if (timer !== undefined) clearInterval(timer) })
async function submit() {
  if (pending.value || auth.busy || remainingCooldown(auth.resetCooldownUntil)) return
  error.value = ''; sent.value = false
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.value.trim())) { error.value = 'Enter a valid email address.'; return }
  if (!isDeviceOnline()) { error.value = 'Connect to the internet to request a reset.'; return }
  const attempt = generation
  pending.value = true
  try {
    await auth.requestPasswordReset(email.value.trim())
    if (attempt === generation) sent.value = true
  } catch {
    if (attempt === generation) error.value = 'Could not request reset. Sign out if necessary and try again later.'
  } finally { pending.value = false; now.value = Date.now() }
}
</script>
<style scoped>
.recovery { box-sizing: border-box; width: 100%; max-width: 460px; margin: auto; padding: calc(24px + var(--ion-safe-area-top, 0px)) 24px calc(24px + var(--ion-safe-area-bottom, 0px)); color: #172b2b; overflow-wrap: anywhere; line-height: 1.5; }
h1 { color: #087c6d; font-size: 1.8rem; }
label { display: block; margin: 16px 0 6px; font-weight: 600; }
input, button { box-sizing: border-box; width: 100%; min-height: 48px; padding: 12px; border: 1px solid #94a3b8; border-radius: 10px; font: inherit; }
input { background: white; color: #172b2b; }
button { margin-top: 12px; color: white; background: #087c6d; font-weight: 700; }
button:disabled { opacity: .65; }
a { display: inline-flex; align-items: center; min-height: 44px; color: #087c6d; font-weight: 700; }
.error { color: #a52127; }
:focus-visible { outline: 3px solid #172b2b; outline-offset: 2px; }
</style>
