<template>
  <ion-page><ion-content :fullscreen="true"><main class="callback">
    <h1>Google sign-in</h1>
    <p v-if="loading" role="status">{{ stage }}</p>
    <section v-else role="alert">
      <h2>Could not complete sign-in</h2>
      <p>The request may have been cancelled, expired or opened in another browser. Return to login and try again.</p>
      <p class="diagnostic">Last step: {{ stage }}</p>
      <a href="/login">Back to login</a>
    </section>
  </main></ion-content></ion-page>
</template>
<script setup lang="ts">
import { IonPage, IonContent } from '@ionic/vue'
import { onMounted, onBeforeUnmount, ref } from 'vue'
import { useAuthStore } from '@/stores/auth'
import { readConfirmationCode } from '@/config/verification'
import { clearGoogleAttempt } from '@/config/googleAuth'
const auth = useAuthStore()
const loading = ref(true)
const stage = ref('Checking sign-in request…')
let active = true
let timer: ReturnType<typeof setTimeout> | undefined
onBeforeUnmount(() => { active = false; clearTimeout(timer) })
onMounted(async () => {
  const code = readConfirmationCode(new URL(window.location.href))
  timer = setTimeout(() => { if (active) { active = false; loading.value = false; console.warn('[Taevago OAuth] Timeout:', stage.value) } }, 30_000)
  try {
    // Scrub the code without initiating a second Ionic navigation to this page.
    window.history.replaceState(window.history.state, '', '/auth/google-callback')
    const destination = await auth.completeGoogleSignIn(code, step => { if (active) stage.value = step })
    if (!active) return
    if (!auth.canAccessCore()) throw new Error('Session unavailable')
    stage.value = 'Opening Explore…'
    // OAuth returns from an external site: restart the shell with the saved SDK
    // session instead of navigating while the Ionic outlet is initializing.
    window.location.replace(destination)
  } catch { clearGoogleAttempt(); if (active) { console.warn('[Taevago OAuth] Failed at:', stage.value); loading.value = false } }
  finally { clearTimeout(timer) }
})
</script>
<style scoped>
.callback { max-width: 460px; margin: auto; padding: calc(24px + var(--ion-safe-area-top, 0px)) 24px 24px; color: #172b2b; line-height: 1.5; overflow-wrap: anywhere; }
h1, a { color: #087c6d; }
a { display: inline-flex; align-items: center; min-height: 44px; font-weight: 700; }
</style>
