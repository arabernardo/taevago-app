<template>
  <ion-page>
    <ion-content :fullscreen="true" class="welcome-content">
      <main class="welcome">
        <header class="welcome-brand">
          <img :src="logo" width="88" height="88" alt="" />
          <p class="brand-name">Taevago</p>
          <h1>When nature calls, we've got you.</h1>
          <p class="intro">Find nearby comfort rooms and help others find their next stop.</p>
        </header>
        <ul class="benefits">
          <li><ion-icon :icon="locationOutline" aria-hidden="true" />Find nearby restrooms</li>
          <li><ion-icon :icon="navigateOutline" aria-hidden="true" />Get walking directions</li>
          <li><ion-icon :icon="trophyOutline" aria-hidden="true" />Contribute and become a Tae Hero</li>
        </ul>
        <div class="actions">
          <router-link class="action primary" to="/register">Create an account</router-link>
          <router-link class="action secondary" to="/login">Log in</router-link>
          <p class="account-note">An account is required to use Taevago.</p>
        </div>
        <p class="demo-note">Development preview — sample restroom data. Account screens are being prepared.</p>
      </main>
    </ion-content>
  </ion-page>
</template>

<script setup lang="ts">
import { IonContent, IonIcon, IonPage } from '@ionic/vue'
import { locationOutline, navigateOutline, trophyOutline } from 'ionicons/icons'
import { RouterLink } from 'vue-router'

const logo = import.meta.env.BASE_URL + 'icons/icon-192.png'
</script>

<style scoped>
.welcome-content { --background: #f6f7f9; }
.welcome {
  box-sizing: border-box;
  width: 100%;
  max-width: 460px;
  min-height: 100%;
  margin: 0 auto;
  padding: calc(24px + var(--ion-safe-area-top, 0px))
    max(24px, var(--ion-safe-area-right, 0px))
    calc(24px + var(--ion-safe-area-bottom, 0px))
    max(24px, var(--ion-safe-area-left, 0px));
  display: flex;
  flex-direction: column;
  justify-content: center;
  gap: 24px;
  color: #172b2b;
  overflow-wrap: anywhere;
}
.welcome-brand { text-align: center; }
.welcome-brand img { display: block; margin: 0 auto 12px; border-radius: 22px; }
.brand-name { color: #087c6d; font-size: 1.5rem; font-weight: 800; margin: 0 0 12px; }
h1 { font-size: clamp(1.4rem, 5vw, 1.9rem); line-height: 1.2; margin: 0 0 10px; }
.intro { color: #475569; line-height: 1.5; margin: 0; }
.benefits { list-style: none; padding: 0; margin: 0; display: grid; gap: 14px; }
.benefits li { display: flex; align-items: center; gap: 12px; line-height: 1.4; }
.benefits ion-icon { flex: 0 0 24px; font-size: 24px; color: #087c6d; }
.actions { display: grid; gap: 10px; }
.action {
  display: flex; align-items: center; justify-content: center;
  min-height: 48px; box-sizing: border-box; padding: 12px 16px;
  border: 1px solid #087c6d; border-radius: 12px;
  text-decoration: none; font-weight: 700; text-align: center;
}
.primary { background: #087c6d; color: white; }
.secondary { background: white; color: #087c6d; }
.action:focus-visible { outline: 3px solid #172b2b; outline-offset: 3px; }
.account-note, .demo-note { text-align: center; font-size: .8rem; color: #475569; line-height: 1.4; margin: 0; }
@media (orientation: landscape) and (max-height: 500px) {
  .welcome { justify-content: flex-start; gap: 16px; }
  .welcome-brand img { width: 64px; height: 64px; }
}
</style>
