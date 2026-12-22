import { IonicVue } from '@ionic/vue'
import { VueQueryPlugin } from '@tanstack/vue-query'
import { createPinia } from 'pinia'
import { Capacitor } from '@capacitor/core'
import { createApp } from 'vue'
import App from './App.vue'
import router from './router'
import { appEnvironment } from './config/environment'
import { queryDefaultsFor } from './config/queryDefaults'
import { registerWebServiceWorker } from './services/pwa'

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

// Desktop phone preview is a development-only feature.
const frameMode = new URLSearchParams(window.location.search).get('frame')
const isNative = Capacitor.isNativePlatform()
const isStandalone = window.matchMedia('(display-mode: standalone)').matches
const showPhoneFrame = appEnvironment.allowDevTools && !isNative && !isStandalone && frameMode !== 'off'

document.documentElement.classList.toggle('web-phone-frame', showPhoneFrame)

const app = createApp(App)
  .use(IonicVue)
  .use(createPinia())
  .use(VueQueryPlugin, {
    queryClientConfig: { defaultOptions: queryDefaultsFor(appEnvironment.dataSource) },
  })
  .use(router)

router.isReady().then(() => {
  app.mount('#app')
  // The app remains usable even if offline setup is unavailable or fails.
  void registerWebServiceWorker({ dev: import.meta.env.DEV, native: isNative })
})
