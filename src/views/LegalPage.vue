<template>
  <ion-page>
    <ion-header>
      <ion-toolbar>
        <ion-buttons slot="start"><ion-back-button default-href="/" /></ion-buttons>
        <ion-title>{{ doc.title }}</ion-title>
      </ion-toolbar>
    </ion-header>
    <ion-content class="ion-padding">
      <article class="legal">
        <template v-if="isLegalPublished(doc)">
          <p class="muted">Last updated: {{ doc.lastUpdated }}</p>
          <section v-for="section in doc.sections" :key="section.heading">
            <h2>{{ section.heading }}</h2>
            <p v-for="(paragraph, i) in section.paragraphs" :key="i">{{ paragraph }}</p>
          </section>
        </template>
        <p v-else role="status" class="pending">
          The Taevago {{ doc.title }} has not been published yet. It will appear here before public release.
        </p>
      </article>
    </ion-content>
  </ion-page>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { IonPage, IonHeader, IonToolbar, IonTitle, IonButtons, IonBackButton, IonContent } from '@ionic/vue'
import { LEGAL_DOCUMENTS, isLegalPublished, type LegalDocument, type LegalKind } from '@/content/legal'

const props = defineProps<{ kind: LegalKind }>()
const doc = computed<LegalDocument>(() => LEGAL_DOCUMENTS[props.kind])
</script>

<style scoped>
.legal { max-width: 720px; margin: 0 auto; line-height: 1.55; overflow-wrap: anywhere; }
.legal h2 { font-size: 1.1rem; margin-top: 1.5rem; }
.pending { padding: 12px; border-radius: 8px; background: var(--ion-color-light); }
</style>
