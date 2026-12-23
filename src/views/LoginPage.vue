<template>
  <ion-page>
    <ion-content :fullscreen="true">
      <main class="login">
        <router-link class="back" to="/welcome">← Back to welcome</router-link>
        <h1>Log in</h1>
        <p class="intro">Log in to find your next comfort room.</p>
        <p v-if="offline" role="status" class="notice">You are offline. Connect to the internet to log in or renew your session.</p>

        <p v-if="auth.status === 'idle' || auth.status === 'loading'" role="status">Checking your session…</p>
        <section v-else-if="auth.status === 'error'" class="notice">
          <p role="alert">Could not restore your session. Please try again.</p>
          <button type="button" :disabled="auth.busy" @click="initialize">Retry</button>
        </section>
        <p v-else-if="canContinue" role="status">Opening Taevago…</p>
        <section v-else-if="auth.hasSession" class="notice">
          <p>Complete verification or recovery, or renew your session before continuing.</p>
          <button v-if="!canContinue && !auth.recoveryPending" type="button" :disabled="offline || auth.busy || auth.sessionChecking" @click="retrySession">{{ auth.sessionChecking ? 'Checking…' : 'Retry session' }}</button>
          <button class="sign-out" type="button" :disabled="auth.busy || submitting" @click="signOut">Sign out</button>
        </section>
        <form v-else novalidate @submit.prevent="submit">
          <fieldset :disabled="submitting || auth.busy">
            <label for="login-email">Email address</label>
            <input id="login-email" v-model="fields.email" type="email" autocomplete="username" inputmode="email" required
              :aria-invalid="!!errors.email" aria-describedby="login-email-error" />
            <p id="login-email-error" class="error">{{ errors.email }}</p>
            <label for="login-password">Password</label>
            <div class="password-row">
              <input id="login-password" v-model="fields.password" :type="showPassword ? 'text' : 'password'"
                autocomplete="current-password" required :aria-invalid="!!errors.password" aria-describedby="login-password-error" />
              <button type="button" :aria-pressed="showPassword" aria-controls="login-password" @click="showPassword = !showPassword">{{ showPassword ? 'Hide' : 'Show' }}</button>
            </div>
            <p id="login-password-error" class="error">{{ errors.password }}</p>
            <button class="primary" type="submit" :disabled="offline || submitting || auth.busy">{{ submitting ? 'Logging in…' : 'Log in' }}</button>
          </fieldset>
        </form>
        <GoogleSignIn v-if="auth.status === 'signed-out'" :disabled="offline || submitting" />
        <p v-if="!auth.hasSession"><router-link to="/forgot-password">Forgot password?</router-link></p>
        <p v-if="!auth.hasSession"><router-link to="/verify-email">Need another confirmation email?</router-link></p>
        <p v-if="failure" role="alert" class="error">{{ failure }}</p>
        <p v-if="!auth.hasSession" class="footer">New to Taevago? <router-link to="/register">Create an account</router-link></p>
        <p class="preview-note">Development preview — use a verified test account.</p>
      </main>
    </ion-content>
  </ion-page>
</template>

<script setup lang="ts">
import { isDeviceOnline } from '@/services/connectivity'
import { IonContent, IonPage, onIonViewWillLeave } from '@ionic/vue'
import { computed, reactive, ref, onMounted, onBeforeUnmount, watch } from 'vue'
import { RouterLink, useRouter, useRoute } from 'vue-router'
import { useNetwork } from '@/composables/useNetwork'
import GoogleSignIn from '@/components/GoogleSignIn.vue'
import { useAuthStore } from '@/stores/auth'
import { safeReturnPath } from '@/config/authAccess'
import { validateLogin, type LoginFields, type LoginErrors } from '@/config/login'

const auth = useAuthStore()
const { offline } = useNetwork()
const router = useRouter()
const route = useRoute()
const fields = reactive<LoginFields>({ email: '', password: '' })
const errors = ref<LoginErrors>({})
const showPassword = ref(false)
const submitting = ref(false)
const failure = ref('')
let generation = 0

const canContinue = computed(() => auth.coreAllowed)

async function initialize() { await auth.initialize() }
async function retrySession() {
  failure.value = ''
  await auth.reconcileSession(true)
  if (auth.canAccessCore()) await continueToApp()
  else failure.value = 'Session unavailable. Sign out and log in again, or retry when online.'
}
onMounted(() => { void initialize() })
watch(canContinue, allowed => { if (allowed && !submitting.value && route.path === '/login') void continueToApp() }, { immediate: true })

function clearPassword() {
  fields.password = ''
  showPassword.value = false
}
function clearForm() {
  generation++
  fields.email = ''
  clearPassword()
  errors.value = {}
  failure.value = ''
}
onIonViewWillLeave(clearForm)
onBeforeUnmount(clearForm)

async function continueToApp() {
  if (!auth.canAccessCore()) {
    failure.value = 'A verified, active session is required. Please sign out and log in again.'
    return
  }
  clearPassword()
  await router.replace(safeReturnPath(route.query.returnTo))
}
async function submit() {
  if (submitting.value || auth.busy || auth.status !== 'signed-out') return
  failure.value = ''
  errors.value = validateLogin(fields)
  if (Object.keys(errors.value).length) return
  if (!isDeviceOnline()) {
    failure.value = 'You are offline. Connect to the internet to log in.'
    return
  }
  const attempt = generation
  submitting.value = true
  try {
    await auth.login(fields.email.trim(), fields.password)
    if (generation !== attempt) return
    if (!canContinue.value) {
      failure.value = 'Could not establish a verified session. Check your email confirmation or try again.'
      return
    }
    await continueToApp()
  } catch {
    if (generation === attempt) failure.value = 'Could not log in. Check your email and password, confirm your email, or try again later.'
  } finally {
    if (generation === attempt) clearPassword()
    submitting.value = false
  }
}
async function signOut() {
  if (submitting.value || auth.busy) return
  failure.value = ''
  const attempt = generation
  submitting.value = true
  try {
    const result = await auth.logout()
    if (generation === attempt && result?.localOnly) failure.value = 'Logged out on this device. Server revocation was not confirmed.'
  }
  catch { if (generation === attempt) failure.value = 'Could not log out. Please try again.' }
  finally { submitting.value = false }
}
</script>

<style scoped>
.login { box-sizing: border-box; width: 100%; max-width: 460px; margin: 0 auto; color: #172b2b;
  padding: calc(20px + var(--ion-safe-area-top, 0px)) max(20px, var(--ion-safe-area-right, 0px))
    calc(24px + var(--ion-safe-area-bottom, 0px)) max(20px, var(--ion-safe-area-left, 0px)); overflow-wrap: anywhere; }
h1 { font-size: 1.8rem; margin: 12px 0 8px; color: #087c6d; }
.intro, .footer, .preview-note { color: #475569; line-height: 1.5; }
a { color: #087c6d; font-weight: 700; display: inline-flex; align-items: center; min-height: 44px; }
fieldset { border: 0; margin: 0; padding: 0; min-width: 0; }
label { display: block; font-weight: 600; margin: 12px 0 6px; }
input { box-sizing: border-box; width: 100%; min-width: 0; min-height: 48px; padding: 12px; border: 1px solid #94a3b8; border-radius: 10px; background: #fff; color: #172b2b; font: inherit; }
.password-row { display: flex; gap: 8px; }
.password-row input { flex: 1; }
button { font: inherit; font-weight: 700; min-height: 48px; padding: 10px 14px; border-radius: 10px; background: #fff; color: #087c6d; border: 1px solid #087c6d; }
.primary { width: 100%; background: #087c6d; color: white; margin-top: 16px; }
.sign-out { width: 100%; margin-top: 10px; }
button:disabled { opacity: .65; }
:focus-visible { outline: 3px solid #172b2b; outline-offset: 2px; }
.error { color: #a52127; font-size: .85rem; margin: 4px 0 0; }
.error:empty { display: none; }
[aria-invalid=true] { border-color: #a52127; }
.notice { padding: 12px; border: 1px solid #cbd5e1; border-radius: 10px; margin-top: 16px; background: #fff; line-height: 1.5; }
.footer, .preview-note { text-align: center; }
.preview-note { font-size: .8rem; }
</style>
