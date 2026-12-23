<template>
  <ion-page><ion-content :fullscreen="true"><main class="recovery">
    <h1>Reset password</h1>
    <p v-if="state === 'loading'" role="status">Checking your reset link…</p>
    <section v-else-if="state === 'success'" role="status">
      <p>Password updated. Log in with your new password.</p><router-link to="/login">Go to login</router-link>
    </section>
    <form v-else-if="state === 'ready' && auth.recoveryReady" novalidate @submit.prevent="submit">
      <label for="new-password">New password</label>
      <input id="new-password" v-model="password" :type="show ? 'text' : 'password'" autocomplete="new-password" :disabled="pending" aria-describedby="new-password-requirements" required minlength="8" />
      <p id="new-password-requirements" class="password-requirements">{{ PASSWORD_REQUIREMENTS }}</p>
      <label for="confirm-new-password">Confirm password</label>
      <input id="confirm-new-password" v-model="confirmation" :type="show ? 'text' : 'password'" autocomplete="new-password" :disabled="pending" />
      <button type="button" :aria-pressed="show" @click="show = !show">{{ show ? 'Hide passwords' : 'Show passwords' }}</button>
      <button type="submit" :disabled="pending || auth.busy">{{ pending ? 'Updating…' : 'Update password' }}</button>
    </form>
    <section v-else role="alert">
      <p>This reset link is unavailable, expired or already used. Request a new link using the same browser.</p>
      <button v-if="auth.hasSession" type="button" :disabled="pending || auth.busy" @click="cancel">Sign out to request another link</button>
      <router-link v-else to="/forgot-password">Request another link</router-link>
    </section>
    <p v-if="error" role="alert" class="error">{{ error }}</p>
    <button v-if="state === 'ready' && auth.recoveryReady" type="button" :disabled="pending || auth.busy" @click="cancel">Cancel and sign out</button>
  </main></ion-content></ion-page>
</template>
<script setup lang="ts">
import { isDeviceOnline } from '@/services/connectivity'
import { IonPage, IonContent, onIonViewWillLeave } from '@ionic/vue'
import { ref, onMounted, onBeforeUnmount } from 'vue'
import { RouterLink, useRouter } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import { readConfirmationCode } from '@/config/verification'
import { PASSWORD_REQUIREMENTS } from '@/config/passwordPolicy'
import { validateNewPassword } from '@/config/passwordRecovery'
const auth = useAuthStore()
const router = useRouter()
const state = ref<'loading' | 'ready' | 'error' | 'success'>('loading')
const password = ref('')
const confirmation = ref('')
const show = ref(false)
const pending = ref(false)
const error = ref('')
let generation = 0
function clear() { generation++; password.value = ''; confirmation.value = ''; show.value = false }
onIonViewWillLeave(clear)
onBeforeUnmount(clear)
onMounted(async () => {
  const code = readConfirmationCode(new URL(window.location.href))
  const attempt = generation
  try {
    await router.replace({ path: '/reset-password', query: {}, hash: '' })
    await auth.initialize()
    if (!code || !isDeviceOnline()) throw new Error('Invalid link')
    await auth.beginPasswordRecovery(code)
    if (generation === attempt) state.value = 'ready'
  } catch { if (generation === attempt) state.value = 'error' }
})
async function submit() {
  if (pending.value || auth.busy || !auth.recoveryReady) return
  error.value = validateNewPassword(password.value, confirmation.value)
  if (error.value) return
  if (!isDeviceOnline()) { error.value = 'Connect to the internet to update your password.'; return }
  const attempt = generation
  pending.value = true
  try {
    await auth.finishPasswordRecovery(password.value, confirmation.value)
    if (generation === attempt) state.value = 'success'
  } catch {
    if (generation === attempt) error.value = 'Could not finish reset. Try again or sign out and request a new link.'
  } finally { if (generation === attempt) { password.value = ''; confirmation.value = ''; show.value = false }; pending.value = false }
}
async function cancel() {
  if (pending.value || auth.busy) return
  pending.value = true
  try { await auth.logout(); await router.replace('/forgot-password') }
  catch { error.value = 'Could not sign out. Please retry.' }
  finally { pending.value = false }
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
.password-requirements { margin: 6px 0; color: #475569; font-size: .85rem; line-height: 1.45; }
.error { color: #a52127; }
:focus-visible { outline: 3px solid #172b2b; outline-offset: 2px; }
</style>
