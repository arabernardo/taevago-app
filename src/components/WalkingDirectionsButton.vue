<template>
  <div class="directions">
    <ion-button type="button" expand="block" :color="color" :size="size"
      :href="!native && url ? url : undefined"
      :target="!native && url ? '_blank' : undefined"
      :rel="!native && url ? 'noopener noreferrer' : undefined"
      :disabled="!url || opening" aria-label="Take me there — walking directions in Google Maps"
      @click="open">
      <ion-icon slot="start" :icon="navigateOutline" aria-hidden="true" />
      {{ opening ? 'Opening Google Maps…' : 'Take me there' }}
    </ion-button>
    <p class="directions-note">
      {{ url ? 'Walking directions in Google Maps' : 'Directions unavailable — invalid location.' }}
      <span v-if="url && sample"> · Sample pin, not for real navigation.</span>
    </p>
    <div v-if="failed && url" class="directions-fallback" role="status">
      <p>Could not open Google Maps. Try again or copy the link into your browser.</p>
      <input ref="fallbackLink" type="url" readonly :value="url" aria-label="Google Maps walking directions link"
        @focus="selectLink" />
      <ion-button type="button" fill="outline" size="small" :disabled="copying" @click="copyLink">
        {{ copying ? 'Copying…' : 'Copy link' }}
      </ion-button>
      <p v-if="copyNotice" role="status">{{ copyNotice }}</p>
    </div>
  </div>
</template>

<script setup lang="ts">
import { IonButton, IonIcon } from '@ionic/vue'
import { navigateOutline } from 'ionicons/icons'
import { computed, ref, watch } from 'vue'
import { appEnvironment } from '@/config/environment'
import { openNativeWalkingDirections, usesNativeNavigation, walkingDirectionsUrl } from '@/services/navigation'
import type { LatLng } from '@/types'

const props = withDefaults(defineProps<{
  destination: LatLng
  color?: string
  size?: 'small' | 'default' | 'large'
  beforeOpen?: () => boolean
}>(), { color: 'primary', size: 'default' })
const native = usesNativeNavigation()
const sample = appEnvironment.dataSource === 'mock'
const url = computed(() => walkingDirectionsUrl(props.destination))
const opening = ref(false)
const failed = ref(false)
const fallbackLink = ref<HTMLInputElement | null>(null)
const copying = ref(false)
const copyNotice = ref('')
let destinationRevision = 0
watch(url, () => {
  destinationRevision++
  failed.value = false
  copyNotice.value = ''
}, { flush: 'sync' })

function selectLink(event: FocusEvent) {
  ;(event.target as HTMLInputElement).select()
}

function canOpen() {
  try { return !props.beforeOpen || props.beforeOpen() } catch { return false }
}

async function copyLink() {
  if (!failed.value || !url.value || copying.value || !canOpen()) return
  const link = url.value
  const revision = destinationRevision
  copying.value = true
  copyNotice.value = ''
  try {
    await navigator.clipboard.writeText(link)
    if (destinationRevision === revision && failed.value) copyNotice.value = 'Link copied.'
  } catch {
    if (destinationRevision === revision && failed.value) {
      fallbackLink.value?.focus()
      fallbackLink.value?.select()
      copyNotice.value = 'Link selected. Use your device’s Copy command.'
    }
  } finally {
    copying.value = false
  }
}

async function open(event: MouseEvent) {
  if (!url.value || opening.value) {
    event.preventDefault()
    return
  }
  if (!canOpen()) {
    event.preventDefault()
    return
  }

  // The browser/PWA handles the anchor on the original user gesture. On
  // native, never navigate the Taevago WebView away from the app.
  if (!native) return
  event.preventDefault()
  const revision = destinationRevision
  const destination = { ...props.destination }
  opening.value = true
  failed.value = false
  copyNotice.value = ''
  try {
    const opened = await openNativeWalkingDirections(destination)
    if (destinationRevision === revision) failed.value = !opened
  } catch {
    if (destinationRevision === revision) failed.value = true
  } finally {
    opening.value = false
  }
}
</script>

<style scoped>
.directions { min-width: 0; }
.directions ion-button { min-height: 44px; }
.directions-note { margin: 4px 0 10px; font-size: 0.8rem; color: var(--ion-color-medium-shade); overflow-wrap: anywhere; }
.directions-fallback { margin: 8px 0 12px; padding: 8px; border-radius: 8px; background: var(--ion-color-light); }
.directions-fallback p { margin: 0 0 6px; font-size: 0.85rem; }
.directions-fallback input { box-sizing: border-box; width: 100%; min-height: 44px; padding: 8px; border: 1px solid var(--ion-color-medium); border-radius: 6px; background: var(--ion-background-color); color: var(--ion-text-color); font: inherit; user-select: text; }
</style>
