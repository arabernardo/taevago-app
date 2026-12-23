<template>
  <ion-page>
    <ion-content :fullscreen="true">
      <main class="registration">
        <router-link class="back" to="/welcome">← Back to welcome</router-link>
        <h1>Join Taevago</h1>
        <p class="intro">Create your account to find nearby comfort rooms.</p>
        <p v-if="offline" role="status" class="notice">You are offline. Connect to the internet to create an account.</p>
        <section v-if="completed" role="status" class="notice">
          <h2>Check your email</h2>
          <p>If registration can proceed, a confirmation email will be sent. Follow its instructions before logging in. Check your spam folder too.</p>
          <p>Open the link on the same browser and origin where you registered.</p>
          <router-link to="/verify-email">Resend verification email</router-link>
          <router-link to="/login">Go to login</router-link>
        </section>
        <form v-else novalidate @submit.prevent="submit">
          <fieldset :disabled="submitting || auth.busy">
            <label for="display-name">Display name</label>
            <input id="display-name" v-model="fields.displayName" autocomplete="nickname" required
              :aria-invalid="!!errors.displayName" aria-describedby="name-error" />
            <p id="name-error" class="error">{{ errors.displayName }}</p>
            <label for="email">Email address</label>
            <input id="email" v-model="fields.email" type="email" autocomplete="email" inputmode="email" required
              :aria-invalid="!!errors.email" aria-describedby="email-error" />
            <p id="email-error" class="error">{{ errors.email }}</p>
            <label for="password">Password</label>
            <div class="password-row">
              <input id="password" v-model="fields.password" :type="showPassword ? 'text' : 'password'"
                autocomplete="new-password" required minlength="8" :aria-invalid="!!errors.password" aria-describedby="password-requirements password-error" />
              <button type="button" :aria-pressed="showPassword" aria-controls="password" @click="showPassword = !showPassword">{{ showPassword ? 'Hide' : 'Show' }}</button>
            </div>
            <p id="password-requirements" class="password-requirements">{{ PASSWORD_REQUIREMENTS }}</p>
            <p id="password-error" class="error">{{ errors.password ? 'Password does not meet the requirements.' : '' }}</p>
            <label for="confirmation">Confirm password</label>
            <div class="password-row">
              <input id="confirmation" v-model="fields.confirmation" :type="showConfirmation ? 'text' : 'password'"
                autocomplete="new-password" required :aria-invalid="!!errors.confirmation" aria-describedby="confirmation-error" />
              <button type="button" :aria-pressed="showConfirmation" aria-controls="confirmation" @click="showConfirmation = !showConfirmation">{{ showConfirmation ? 'Hide' : 'Show' }}</button>
            </div>
            <p id="confirmation-error" class="error">{{ errors.confirmation }}</p>
            <div class="notice">
              <strong>Development preview only</strong>
              <p>Your email and display name are stored in Supabase for account testing. Use a test account. Full Terms of Service and Privacy Policy are not published yet; public registration must wait until they are ready.</p>
              <label class="ack"><input v-model="fields.acknowledged" type="checkbox" required
                :aria-invalid="!!errors.acknowledged" aria-describedby="ack-error" /> I understand this is a development preview.</label>
              <p id="ack-error" class="error">{{ errors.acknowledged }}</p>
            </div>
            <p v-if="failure" role="alert" class="error">{{ failure }}</p>
            <button class="primary" type="submit" :disabled="offline || submitting || auth.busy">{{ submitting ? 'Creating account…' : 'Create account' }}</button>
          </fieldset>
        </form>
        <GoogleSignIn v-if="!completed" :disabled="offline || submitting" />
        <p v-if="!completed" class="footer">Already have an account? <router-link to="/login">Log in</router-link></p>
        <p class="footer legal-links"><router-link to="/privacy">Privacy Policy</router-link> · <router-link to="/terms">Terms of Use</router-link></p>
      </main>
    </ion-content>
  </ion-page>
</template>

<script setup lang="ts">
import { isDeviceOnline } from '@/services/connectivity'
import { IonContent, IonPage, onIonViewWillLeave } from '@ionic/vue'
import { reactive, ref, onBeforeUnmount } from 'vue'
import { RouterLink } from 'vue-router'
import { useNetwork } from '@/composables/useNetwork'
import GoogleSignIn from '@/components/GoogleSignIn.vue'
import { useAuthStore } from '@/stores/auth'
import { PASSWORD_REQUIREMENTS } from '@/config/passwordPolicy'
import { validateRegistration, type RegistrationFields, type RegistrationErrors } from '@/config/registration'

const auth = useAuthStore()
const { offline } = useNetwork()
const fields = reactive<RegistrationFields>({ displayName: '', email: '', password: '', confirmation: '', acknowledged: false })
const errors = ref<RegistrationErrors>({})
const showPassword = ref(false)
const showConfirmation = ref(false)
const submitting = ref(false)
const completed = ref(false)
const failure = ref('')
let generation = 0

function clearPasswords() {
  fields.password = ''
  fields.confirmation = ''
  showPassword.value = false
  showConfirmation.value = false
}
function clearForm() {
  generation++
  clearPasswords()
  fields.displayName = ''
  fields.email = ''
  fields.acknowledged = false
  errors.value = {}
  failure.value = ''
  completed.value = false
}
onIonViewWillLeave(clearForm)
onBeforeUnmount(clearForm)

async function submit() {
  if (submitting.value || auth.busy || completed.value) return
  failure.value = ''
  errors.value = validateRegistration(fields)
  if (Object.keys(errors.value).length) return
  if (!isDeviceOnline()) {
    failure.value = 'You are offline. Connect to the internet to create an account.'
    return
  }
  const attempt = generation
  submitting.value = true
  try {
    const result = await auth.register({
      email: fields.email.trim(), displayName: fields.displayName.trim(), password: fields.password,
    })
    if (!result.needsEmailVerification) {
      // A misconfigured provider must not turn signup into an entry bypass.
      await auth.logout()
      throw new Error('Email verification is required')
    }
    if (generation === attempt) {
      completed.value = true
      fields.email = ''
      fields.displayName = ''
    }
  } catch {
    if (generation === attempt) failure.value = 'Could not complete registration. Check your details or try again later.'
  } finally {
    if (generation === attempt) clearPasswords()
    submitting.value = false
  }
}
</script>

<style scoped>
.registration { box-sizing: border-box; width: 100%; max-width: 460px; margin: 0 auto; color: #172b2b;
  padding: calc(20px + var(--ion-safe-area-top, 0px)) max(20px, var(--ion-safe-area-right, 0px))
    calc(24px + var(--ion-safe-area-bottom, 0px)) max(20px, var(--ion-safe-area-left, 0px)); overflow-wrap: anywhere; }
h1 { font-size: 1.8rem; margin: 12px 0 8px; color: #087c6d; }
.intro, .footer { color: #475569; line-height: 1.5; }
a { color: #087c6d; font-weight: 700; display: inline-flex; align-items: center; min-height: 44px; }
fieldset { border: 0; margin: 0; padding: 0; min-width: 0; }
label { display: block; font-weight: 600; margin: 12px 0 6px; }
input:not([type=checkbox]) { box-sizing: border-box; width: 100%; min-width: 0; min-height: 48px; padding: 12px; border: 1px solid #94a3b8; border-radius: 10px; background: #fff; color: #172b2b; font: inherit; }
.password-row { display: flex; gap: 8px; }
.password-row input { flex: 1; }
button { font: inherit; font-weight: 700; min-height: 48px; padding: 10px 14px; border-radius: 10px; background: #fff; color: #087c6d; border: 1px solid #087c6d; }
.primary { width: 100%; background: #087c6d; color: white; margin-top: 16px; }
button:disabled { opacity: .65; }
:focus-visible { outline: 3px solid #172b2b; outline-offset: 2px; }
.password-requirements { margin: 6px 0; color: #475569; font-size: .85rem; line-height: 1.45; }
.error { color: #a52127; font-size: .85rem; margin: 4px 0 0; }
.error:empty { display: none; }
[aria-invalid=true] { border-color: #a52127; }
.notice { padding: 12px; border: 1px solid #cbd5e1; border-radius: 10px; margin-top: 16px; background: #fff; font-size: .9rem; line-height: 1.5; }
.ack { display: flex; align-items: center; gap: 10px; min-height: 44px; }
.ack input { flex: 0 0 20px; width: 20px; height: 20px; }
.footer { text-align: center; }
</style>
