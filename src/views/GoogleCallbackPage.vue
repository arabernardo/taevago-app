<template>
  <ion-page><ion-content :fullscreen="true"><main class="callback">
    <h1>Google sign-in</h1>
    <p v-if="loading" role="status">Completing Google sign-in…</p>
    <section v-else role="alert">
      <h2>Could not complete sign-in</h2>
      <p>The request may have been cancelled, expired or opened in another browser. Return to login and try again.</p>
      <router-link to="/login">Back to login</router-link>
    </section>
  </main></ion-content></ion-page>
</template>
<script setup lang="ts">
import { IonPage, IonContent } from '@ionic/vue'
import { onMounted, ref } from 'vue'
import { RouterLink, useRouter } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import { readConfirmationCode } from '@/config/verification'
import { clearGoogleAttempt } from '@/config/googleAuth'
const auth = useAuthStore()
const router = useRouter()
const loading = ref(true)
onMounted(async () => {
  const code = readConfirmationCode(new URL(window.location.href))
  try {
    await router.replace({ path: '/auth/google-callback', query: {}, hash: '' })
    const destination = await auth.completeGoogleSignIn(code)
    if (!auth.canAccessCore()) throw new Error('Session unavailable')
    await router.replace(destination)
  } catch { clearGoogleAttempt(); loading.value = false }
})
</script>
<style scoped>
.callback { max-width: 460px; margin: auto; padding: calc(24px + var(--ion-safe-area-top, 0px)) 24px 24px; color: #172b2b; line-height: 1.5; overflow-wrap: anywhere; }
h1, a { color: #087c6d; }
a { display: inline-flex; align-items: center; min-height: 44px; font-weight: 700; }
</style>
