<script setup lang="ts">
// Wraps the app on the /sam/ and /josh/ branch previews. The shared preview password only
// keeps casual visitors off unfinished work: this code is public and runs in the browser,
// so it protects nothing. The real family is protected by the normal Gene sign-in.
import { ref, type Component } from 'vue'
import { branch, live, stripHeight } from './mode'

defineProps<{ page: Component }>()
const EXPECTED = 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad'
const KEY = 'gene:preview'
const saved = () => { try { return localStorage.getItem(KEY) } catch { return null } }
const unlocked = ref(saved() === EXPECTED)
const entry = ref('')
const wrong = ref(false)
const title = branch === 'sam' ? 'Sam’s preview' : 'Josh’s preview'
document.title = title + ' · Gene'
document.documentElement.style.setProperty('--strip', stripHeight + 'px')

async function unlock() {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(entry.value.trim()))
  const hash = [...new Uint8Array(bytes)].map(byte => byte.toString(16).padStart(2, '0')).join('')
  wrong.value = hash !== EXPECTED
  if (wrong.value) return
  try { localStorage.setItem(KEY, hash) } catch { /* ask again next time */ }
  unlocked.value = true
}
</script>

<template>
  <div v-if="live" class="live-strip" role="note">Live family · Changes affect everyone</div>
  <component :is="page" v-if="unlocked" />
  <v-app v-else>
    <main class="shell">
      <div class="workspace gate">
        <!-- A plain text box, so browsers don't offer or save a Gene password here. -->
        <form @submit.prevent="unlock">
          <h1>{{ title }}</h1>
          <p>This is unfinished work. Enter the preview password, not your Gene password.</p>
          <label>Preview password<input v-model="entry" name="preview" type="text" autocomplete="off" autocapitalize="none" autocorrect="off" spellcheck="false" required /></label>
          <p v-if="wrong" role="alert">That isn’t the preview password.</p>
          <button class="pill accent">Continue</button>
          <a href="/">Go to the main Gene site</a>
        </form>
      </div>
    </main>
  </v-app>
</template>
