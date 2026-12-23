import { IonicVue } from '@ionic/vue'
import { VueQueryPlugin } from '@tanstack/vue-query'
import { createPinia } from 'pinia'
import { Capacitor } from '@capacitor/core'
import { createApp } from 'vue'
import App from './App.vue'
import router from './router'
import { installAuthGuard } from './router/authGuard'
import { useAuthStore } from './stores/auth'
import { installRepositoryAccess } from './repositories/access'
import { appEnvironment } from './config/environment'
import { queryDefaultsFor } from './config/queryDefaults'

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
// Native builds have no web app manifest; guard against any install event too.
if (isNative) window.addEventListener('beforeinstallprompt', event => event.preventDefault())
const isStandalone = window.matchMedia('(display-mode: standalone)').matches
const showPhoneFrame = appEnvironment.allowDevTools && !isNative && !isStandalone && frameMode !== 'off'

document.documentElement.classList.toggle('web-phone-frame', showPhoneFrame)
document.documentElement.classList.toggle('native-android', isNative && Capacitor.getPlatform() === 'android')

const pinia = createPinia()
const auth = useAuthStore(pinia)
installAuthGuard(router, auth)
installRepositoryAccess(() => auth.canAccessCore() ? auth.user?.id ?? null : null)

const app = createApp(App)
  .use(IonicVue)
  .use(pinia)
  .use(VueQueryPlugin, {
    queryClientConfig: { defaultOptions: queryDefaultsFor(appEnvironment.dataSource) },
  })
  .use(router)

// The app shell owns the single worker registration and update lifecycle.
router.isReady().then(() => app.mount('#app'))
