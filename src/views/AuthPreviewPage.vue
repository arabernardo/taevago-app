<template>
  <ion-page>
    <ion-content>
      <main class="preview">
        <h1>{{ mode === 'register' ? 'Create an account' : 'Log in' }}</h1>
        <p>This screen is being prepared. Authentication is not available from this preview yet.</p>
        <router-link to="/welcome">Back to welcome</router-link>
      </main>
    </ion-content>
  </ion-page>
</template>
<script setup lang="ts">
import { IonContent, IonPage } from '@ionic/vue'
import { RouterLink } from 'vue-router'
defineProps<{ mode: 'register' | 'login' }>()
</script>
<style scoped>
.preview { max-width: 460px; margin: 0 auto; padding: calc(24px + var(--ion-safe-area-top, 0px)) 24px 24px; overflow-wrap: anywhere; }
.preview a { display: inline-flex; align-items: center; min-height: 48px; color: #087c6d; font-weight: 700; }
</style>
