<template>
  <ion-page>
    <ion-content :fullscreen="true">
      <main class="verification">
        <router-link to="/login">← Back to login</router-link>
        <h1>Check your email</h1>
        <p>Confirm your email address before logging in. Open the confirmation link on the same browser and origin where you registered. Check your spam folder.</p>
        <form novalidate @submit.prevent="resend">
          <label for="verification-email">Email address</label>
          <input id="verification-email" v-model="email" type="email" autocomplete="email" inputmode="email" required :disabled="pending || auth.busy" />
          <button type="submit" :disabled="pending || auth.busy || seconds > 0">{{ pending ? 'Sending…' : seconds > 0 ? 'Resend in ' + seconds + 's' : 'Resend verification email' }}</button>
        </form>
        <p v-if="message" role="status">{{ message }}</p>
        <p v-if="error" role="alert" class="error">{{ error }}</p>
        <p>If the email was already confirmed, simply log in. If a replacement link cannot restore your session, try logging in after opening it.</p>
        <router-link to="/login">Go to login</router-link>
      </main>
    </ion-content>
  </ion-page>
</template>
<script setup lang="ts">
import { isDeviceOnline } from '@/services/connectivity'
import { IonContent, IonPage, onIonViewWillLeave } from '@ionic/vue'
import { computed, onMounted, onBeforeUnmount, ref } from 'vue'
import { RouterLink } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import { remainingCooldown } from '@/config/verification'
const auth = useAuthStore()
const email = ref('')
const pending = ref(false)
const message = ref('')
const error = ref('')
const now = ref(Date.now())
const seconds = computed(() => remainingCooldown(auth.verificationCooldownUntil, now.value))
let timer: ReturnType<typeof setInterval> | undefined
let generation = 0
onMounted(() => { timer = setInterval(() => { now.value = Date.now() }, 1000) })
function clear() { generation++; email.value = ''; message.value = ''; error.value = '' }
onIonViewWillLeave(clear)
onBeforeUnmount(() => { clear(); if (timer !== undefined) clearInterval(timer) })
async function resend() {
  if (pending.value || auth.busy || remainingCooldown(auth.verificationCooldownUntil)) return
  message.value = ''; error.value = ''
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.value.trim())) {
    error.value = 'Enter a valid email address.'; return
  }
  if (!isDeviceOnline()) { error.value = 'Connect to the internet to resend an email.'; return }
  const attempt = generation
  pending.value = true
  try {
    await auth.resendConfirmation(email.value.trim())
    if (attempt === generation) message.value = 'If confirmation is needed, an email may be sent. Check your inbox and spam folder.'
  } catch {
    if (attempt === generation) error.value = 'Could not resend confirmation. Please wait and try again.'
  } finally { pending.value = false; now.value = Date.now() }
}
</script>
<style scoped>
.verification { box-sizing: border-box; width: 100%; max-width: 460px; margin: auto; padding: calc(24px + var(--ion-safe-area-top, 0px)) 24px calc(24px + var(--ion-safe-area-bottom, 0px)); color: #172b2b; overflow-wrap: anywhere; line-height: 1.5; }
h1 { color: #087c6d; font-size: 1.8rem; }
label { display: block; font-weight: 600; margin: 16px 0 6px; }
input, button { box-sizing: border-box; width: 100%; min-height: 48px; padding: 12px; border: 1px solid #94a3b8; border-radius: 10px; font: inherit; }
input { background: white; color: #172b2b; }
button { margin-top: 12px; color: white; background: #087c6d; font-weight: 700; }
button:disabled { opacity: .65; }
a { display: inline-flex; align-items: center; min-height: 44px; color: #087c6d; font-weight: 700; }
.error { color: #a52127; }
:focus-visible { outline: 3px solid #172b2b; outline-offset: 2px; }
</style>
