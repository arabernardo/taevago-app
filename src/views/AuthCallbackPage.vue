<template>
  <ion-page>
    <ion-content :fullscreen="true">
      <main class="confirmation">
        <h1>Email confirmation</h1>
        <p v-if="state === 'loading'" role="status">Confirming your email…</p>
        <section v-else-if="state === 'success'" role="status">
          <h2>Email confirmed</h2>
          <p>Your email is confirmed. Log in to continue.</p>
        </section>
        <section v-else role="alert">
          <h2>Could not complete confirmation</h2>
          <p>The link may have expired, already been used, or been opened in a different browser. If your email is already confirmed, you can log in. Otherwise, request another email.</p>
        </section>
        <div v-if="state !== 'loading'" class="actions">
          <router-link to="/login">Go to login</router-link>
          <router-link v-if="state === 'error'" to="/verify-email">Request another email</router-link>
        </div>
      </main>
    </ion-content>
  </ion-page>
</template>
<script setup lang="ts">
import { isDeviceOnline } from '@/services/connectivity'
import { IonContent, IonPage } from '@ionic/vue'
import { onMounted, ref } from 'vue'
import { RouterLink, useRouter } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import { readConfirmationCode } from '@/config/verification'

const auth = useAuthStore()
const router = useRouter()
const state = ref<'loading' | 'success' | 'error'>('loading')

onMounted(async () => {
  const code = readConfirmationCode(new URL(window.location.href))
  try {
    // Replace history entry before contacting provider; do not retain code in URL.
    await router.replace({ path: '/auth/callback', query: {}, hash: '' })
    if (!code || !isDeviceOnline()) throw new Error('Invalid confirmation')
    await auth.exchangeConfirmationCode(code)
    state.value = 'success'
  } catch {
    state.value = 'error'
  }
})
</script>
<style scoped>
.confirmation { box-sizing: border-box; width: 100%; max-width: 460px; margin: auto; padding: calc(24px + var(--ion-safe-area-top, 0px)) 24px calc(24px + var(--ion-safe-area-bottom, 0px)); color: #172b2b; overflow-wrap: anywhere; line-height: 1.5; }
h1 { color: #087c6d; font-size: 1.8rem; }
h2 { font-size: 1.25rem; }
.actions { display: grid; gap: 12px; margin-top: 24px; }
a { display: flex; align-items: center; justify-content: center; min-height: 48px; border: 1px solid #087c6d; border-radius: 10px; color: #087c6d; font-weight: 700; text-decoration: none; padding: 8px; }
a:focus-visible { outline: 3px solid #172b2b; outline-offset: 2px; }
</style>
