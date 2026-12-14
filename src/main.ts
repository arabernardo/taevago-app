import { IonicVue } from '@ionic/vue'
import { VueQueryPlugin } from '@tanstack/vue-query'
import { createPinia } from 'pinia'
import { Capacitor } from '@capacitor/core'
import { createApp } from 'vue'
import App from './App.vue'
import router from './router'

import '@ionic/vue/css/core.css'
import '@ionic/vue/css/normalize.css'
import '@ionic/vue/css/structure.css'
import '@ionic/vue/css/typography.css'
import '@ionic/vue/css/padding.css'
import '@ionic/vue/css/float-elements.css'
import '@ionic/vue/css/text-alignment.css'
import '@ionic/vue/css/text-transformation.css'
import '@ionic/vue/css/flex-utils.css'
import '@ionic/vue/css/display.css'
import './theme/variables.css'
import './theme/phone-frame.css'

// Show the app in a phone-sized frame on desktop browsers.
// Disabled on native builds, or on the web with ?frame=off (e.g. http://localhost:5173/?frame=off)
const frameOff = new URLSearchParams(window.location.search).get('frame') === 'off'
if (!Capacitor.isNativePlatform() && !frameOff) {
  document.documentElement.classList.add('web-phone-frame')
}

const app = createApp(App).use(IonicVue).use(createPinia()).use(VueQueryPlugin).use(router)

router.isReady().then(() => app.mount('#app'))
