<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { verifyEmail } from '../src/api/auth'
import http from '../src/api/http'
import { emailAction } from './mode'

const action = emailAction!
const url = new URL(location.href)
const token = url.searchParams.get(action)
const name = ref('')
const password = ref('')
const confirm = ref('')
const error = ref('')
const busy = ref(false)
const invite = action === 'invite_token'
const verify = action === 'verify_token'
const title = verify ? 'Verify email' : invite ? 'Accept invitation' : 'Reset password'
url.searchParams.delete(action)
history.replaceState(null, '', url.pathname + url.search + url.hash)

async function submit() {
  if (busy.value) return
  if (!token) { error.value = 'Missing account link.'; return }
  if (password.value !== confirm.value) { error.value = 'Passwords do not match.'; return }
  busy.value = true
  error.value = ''
  try {
    if (verify) await verifyEmail(token)
    else if (invite) await http.post('/viewers/accept', { token, name: name.value.trim(), password: password.value })
    else await http.post('/auth/reset-password', { token, new_password: password.value })
    location.replace('/')
  } catch {
    error.value = 'Could not complete this request. Check the link or request a new one.'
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
          <template v-if="!verify">
            <label v-if="invite">Name<input v-model.trim="name" required maxlength="120" autocomplete="name" /></label>
            <label>New password<input v-model="password" required type="password" minlength="12" maxlength="72" autocomplete="new-password" /></label>
            <label>Confirm password<input v-model="confirm" required type="password" autocomplete="new-password" /></label>
          </template>
          <p v-if="error" role="alert">{{ error }}</p>
          <button class="pill accent" :disabled="busy">{{ busy ? 'Please wait…' : title }}</button>
          <a href="/">Return to Gene</a>
        </form>
      </div>
    </main>
  </v-app>
</template>
