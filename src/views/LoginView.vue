<template>
  <v-app>
    <v-main class="auth-page">
      <v-container class="fill-height d-flex align-center justify-center pa-5">
        <v-card class="auth-card pa-8" elevation="18">
          <div class="auth-mark" aria-hidden="true">🌳</div>
          <h1 class="auth-title">Gene Family Tree</h1>
          <p class="auth-subtitle">
            {{ mode === 'login' ? 'Log in to explore your family history.' : 'Create an account to begin your family tree.' }}
          </p>

          <v-tabs v-model="mode" grow class="auth-tabs mb-5" color="primary">
            <v-tab value="login">Log in</v-tab>
            <v-tab value="signup">Sign up</v-tab>
          </v-tabs>

          <v-window v-model="mode">
            <v-window-item value="login">
              <v-form @submit.prevent="handleLogin">
                <v-text-field
                  v-model="loginEmail"
                  label="Email"
                  type="email"
                  autocomplete="username"
                  variant="outlined"
                  density="comfortable"
                  class="mb-2"
                />
                <v-text-field
                  v-model="loginPassword"
                  label="Password"
                  :type="showLoginPassword ? 'text' : 'password'"
                  :append-inner-icon="showLoginPassword ? 'mdi-eye-off' : 'mdi-eye'"
                  autocomplete="current-password"
                  variant="outlined"
                  density="comfortable"
                  class="mb-1"
                  @click:append-inner="showLoginPassword = !showLoginPassword"
                />
                <div class="d-flex justify-end mb-3">
                  <v-btn variant="text" color="primary" size="small" disabled>Forgot password?</v-btn>
                </div>
                <v-alert v-if="loginError" type="error" variant="tonal" class="mb-4">
                  {{ loginError }}
                </v-alert>
                <v-btn type="submit" color="primary" size="large" block :loading="loading">Log in</v-btn>
                <p class="mock-note mt-4">Initial account: sam@overturegroup.com / abc</p>
              </v-form>
            </v-window-item>

            <v-window-item value="signup">
              <v-form @submit.prevent="handleSignup">
                <v-text-field
                  v-model="signupEmail"
                  label="Email"
                  type="email"
                  autocomplete="username"
                  variant="outlined"
                  density="comfortable"
                  class="mb-2"
                />
                <v-text-field
                  v-model="confirmEmail"
                  label="Confirm email address"
                  type="email"
                  autocomplete="email"
                  variant="outlined"
                  density="comfortable"
                  class="mb-2"
                />
                <v-text-field
                  v-model="signupPassword"
                  label="Create password"
                  :type="showSignupPassword ? 'text' : 'password'"
                  :append-inner-icon="showSignupPassword ? 'mdi-eye-off' : 'mdi-eye'"
                  autocomplete="new-password"
                  variant="outlined"
                  density="comfortable"
                  class="mb-2"
                  @click:append-inner="showSignupPassword = !showSignupPassword"
                />
                <v-text-field
                  v-model="confirmPassword"
                  label="Confirm password"
                  :type="showConfirmPassword ? 'text' : 'password'"
                  :append-inner-icon="showConfirmPassword ? 'mdi-eye-off' : 'mdi-eye'"
                  autocomplete="new-password"
                  variant="outlined"
                  density="comfortable"
                  class="mb-2"
                  @click:append-inner="showConfirmPassword = !showConfirmPassword"
                />
                <v-alert v-if="signupMessage" :type="signupMessageType" variant="tonal" class="mb-4">
                  {{ signupMessage }}
                </v-alert>
                <v-btn type="submit" color="primary" size="large" block>Create account</v-btn>
              </v-form>
            </v-window-item>
          </v-window>
        </v-card>
      </v-container>
    </v-main>
  </v-app>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { useAuthStore } from '../stores/auth'
import { register, verifyEmail } from '../api/auth'

type AuthMode = 'login' | 'signup'

const authStore = useAuthStore()
const router = useRouter()

const mode = ref<AuthMode>('login')
const loginEmail = ref('sam@overturegroup.com')
const loginPassword = ref('abc')
const signupEmail = ref('')
const confirmEmail = ref('')
const signupPassword = ref('')
const confirmPassword = ref('')
const showLoginPassword = ref(false)
const showSignupPassword = ref(false)
const showConfirmPassword = ref(false)
const loading = ref(false)
const loginError = ref('')
const signupMessage = ref('')
const signupMessageType = ref<'error' | 'success'>('error')

async function handleLogin() {
  loading.value = true
  loginError.value = ''

  try {
    const success = await authStore.login(loginEmail.value, loginPassword.value)
    if (!success) {
      loginError.value = 'Enter your email and password.'
      return
    }
    await router.push('/')
  } finally {
    loading.value = false
  }
}

async function handleSignup() {
  signupMessage.value = ''

  if (!signupEmail.value.trim() || !confirmEmail.value.trim() || !signupPassword.value || !confirmPassword.value) {
    signupMessage.value = 'Complete all fields.'
    signupMessageType.value = 'error'
    return
  }
  if (signupEmail.value.trim().toLowerCase() !== confirmEmail.value.trim().toLowerCase()) {
    signupMessage.value = 'Email addresses do not match.'
    signupMessageType.value = 'error'
    return
  }
  if (signupPassword.value.length < 8) {
    signupMessage.value = 'Password must be at least 8 characters.'
    signupMessageType.value = 'error'
    return
  }
  if (signupPassword.value !== confirmPassword.value) {
    signupMessage.value = 'Passwords do not match.'
    signupMessageType.value = 'error'
    return
  }

  try {
    await register(signupEmail.value, signupPassword.value)
    loginEmail.value = signupEmail.value.trim()
    loginPassword.value = ''
    signupEmail.value = ''
    confirmEmail.value = ''
    signupPassword.value = ''
    confirmPassword.value = ''
    mode.value = 'login'
    loginError.value = 'Account created. Check your email to verify it before logging in.'
  } catch {
    signupMessage.value = 'The account could not be created. The email may already be registered.'
    signupMessageType.value = 'error'
  }
}

onMounted(async () => {
  const url = new URL(window.location.href)
  const token = url.searchParams.get('verify_token')
  if (!token) return
  try {
    await verifyEmail(token)
    url.searchParams.delete('verify_token')
    window.history.replaceState({}, '', `${url.pathname}${url.search}`)
    await router.push('/')
  } catch {
    loginError.value = 'The verification link is invalid or has expired.'
  }
})
</script>

<style scoped>
.auth-page {
  background: radial-gradient(circle at top, #34345a 0, #1a1a2e 45%, #10101d 100%);
}

.auth-card {
  width: 100%;
  max-width: 430px;
  border-radius: 14px;
}

.auth-mark {
  margin-bottom: 8px;
  font-size: 2.5rem;
}

.auth-title {
  color: #1a1a2e;
  font-size: 1.65rem;
  line-height: 1.2;
}

.auth-subtitle {
  margin: 6px 0 22px;
  color: #666;
}

.auth-tabs {
  border-radius: 8px;
  background: #eceef4;
}

.mock-note {
  color: #777;
  font-size: 0.78rem;
  text-align: center;
}

@media (max-width: 520px) {
  .auth-card {
    padding: 22px 18px !important;
  }
}
</style>
