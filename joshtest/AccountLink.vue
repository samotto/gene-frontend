<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { isAxiosError } from 'axios'
import { register, verifyEmail } from '../src/api/auth'
import http from '../src/api/http'
import { emailAction, home } from './mode'

const action = emailAction!
const url = new URL(location.href)
const join = action === 'account'
const token = join ? url.hash.slice(9) : url.searchParams.get(action)
const name = ref('')
const password = ref('')
const confirm = ref('')
const error = ref('')
const busy = ref(false)
const email = ref('')
const emailConfirm = ref('')
const sent = ref(false)
const signup = action === 'signup'
const forgot = action === 'forgot'
const invite = action === 'invite_token'
const verify = action === 'verify_token'
const title = join ? 'Join a family tree' : signup ? 'Create an account' : forgot ? 'Request a reset link' : verify ? 'Verify email' : invite ? 'Accept invitation' : 'Reset password'
if (!signup && !forgot) {
  if (join) url.hash = ''
  url.searchParams.delete(action)
  history.replaceState(null, '', url.pathname + url.search + url.hash)
}

async function submit() {
  if (busy.value) return
  if (!signup && !forgot && !token) { error.value = 'Missing account link.'; return }
  if (signup && email.value.toLowerCase() !== emailConfirm.value.toLowerCase()) { error.value = 'Email addresses do not match.'; return }
  if (password.value !== confirm.value) { error.value = 'Passwords do not match.'; return }
  busy.value = true
  error.value = ''
  try {
    if (signup || forgot) {
      if (signup) await register(email.value, password.value)
      else await http.post('/auth/forgot-password', { email: email.value })
      sent.value = true
      password.value = confirm.value = ''
      return
    }
    if (join) {
      await http.post('/links/join', { token, name: name.value, email: email.value, password: password.value }, { withCredentials: false })
      sent.value = true
      return
    }
    if (verify) await verifyEmail(token!)
    else if (invite) await http.post('/viewers/accept', { token, name: name.value.trim(), password: password.value })
    else await http.post('/auth/reset-password', { token, new_password: password.value })
    location.replace(home)
  } catch (err) {
    error.value = join && isAxiosError(err) && err.response?.status === 409 ? 'That account already exists. Sign in instead.' : signup ? 'Could not create your account. Check your email address or try signing in.' :
      forgot ? 'Could not send the request. Try again.' : 'Could not complete this request. Check the link or request a new one.'
  } finally {
    busy.value = false
  }
}
onMounted(() => { if (verify) void submit() })
</script>

<template>
  <v-app>
    <main class="shell">
      <div class="workspace gate">
        <form @submit.prevent="submit">
          <h1>{{ title }}</h1>
          <p v-if="sent" role="status">{{ signup || join ? 'Check your email to verify your account.' : 'If your account is eligible, a reset link was sent.' }}</p>
          <template v-if="!sent && (signup || forgot || join)">
            <label>Email<input v-model.trim="email" type="email" autocomplete="email" required /></label>
            <label v-if="signup">Confirm email<input v-model.trim="emailConfirm" type="email" required /></label>
          </template>
          <template v-if="!sent && !verify && !forgot">
            <label v-if="invite || join">Name<input v-model.trim="name" required maxlength="120" autocomplete="name" /></label>
            <label>New password (8+ characters)<input v-model="password" required type="password" minlength="8" maxlength="72" autocomplete="new-password" /></label>
            <label>Confirm password<input v-model="confirm" required type="password" autocomplete="new-password" /></label>
          </template>
          <p v-if="error" role="alert">{{ error }}</p>
          <button v-if="!sent" class="pill accent" :disabled="busy">{{ busy ? 'Please wait…' : title }}</button>
          <a :href="home">Return to Gene</a>
        </form>
      </div>
    </main>
  </v-app>
</template>
