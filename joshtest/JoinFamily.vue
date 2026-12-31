<script setup lang="ts">
// Opened from an "Account access" link, #account=TOKEN: a welcome, then one thing at a time until the account exists.
// The link decides which family and which person it is for, so neither is ever asked.
import { nextTick, onMounted, ref } from 'vue'
import { isAxiosError } from 'axios'
import { askAgain, joinFamily, whoseLink } from './links'
import { home, testFamily } from './mode'

const token = location.hash.slice('#account='.length)
/** The made-up family has no sign-in, so its own page is where joining ends. */
const gene = testFamily ? location.pathname : home
type Step = 'opening' | 'closed' | 'offline' | 'welcome' | 'notMe' | 'who' | 'password' | 'sent'
const step = ref<Step>('opening')
const who = ref('')
const name = ref('')
const email = ref('')
const password = ref('')
const seen = ref(false)
const busy = ref(false)
const problem = ref('')
const again = ref('')
const heading = ref<HTMLElement>()

async function go(to: Step) {
  step.value = to
  problem.value = ''
  await nextTick()
  heading.value?.focus({ preventScroll: true })
}
async function open() {
  void go('opening')
  try { who.value = await whoseLink(token); void go('welcome') }
  catch (err) { void go(isAxiosError(err) && err.response && err.response.status < 500 && err.response.status !== 429 ? 'closed' : 'offline') }
}
async function join() {
  if (busy.value) return
  busy.value = true
  problem.value = ''
  try {
    await joinFamily({ token, name: name.value, email: email.value, password: password.value })
    password.value = ''
    // The link is used up now, so a refresh should open Gene.
    history.replaceState(null, '', location.pathname + location.search)
    void go('sent')
  } catch (err) {
    const status = isAxiosError(err) ? err.response?.status : undefined
    const detail = isAxiosError(err) ? String((err.response?.data as { detail?: unknown } | undefined)?.detail ?? '') : ''
    if (status === 404) return void go('closed')
    if (status === 409 && detail.startsWith('This person')) problem.value = `${who.value} already has an account. Sign in instead, or ask whoever sent this.`
    else if (status === 409) { await go('who'); problem.value = 'That email already has a Gene account. Use another one, or sign in instead.' }
    else if (status === 422) { await go('who'); problem.value = 'Check your name and email, then try again.' }
    else if (status === 502) problem.value = 'We couldn’t send an email to that address. Check it, then try again.'
    else problem.value = 'That didn’t work. Check your connection and try again.'
  } finally { busy.value = false }
}
async function resend() {
  if (busy.value) return
  busy.value = true
  again.value = ''
  try { await askAgain(email.value); again.value = 'Sent again.' } catch { again.value = 'Couldn’t send it. Try again in a minute.' }
  busy.value = false
}
onMounted(open)
</script>

<template>
  <v-app>
    <main class="jf">
      <div class="jf-top"><svg class="mark" viewBox="0 0 48 48" aria-hidden="true"><path class="mark-folder" d="M9 5H13C19 5 17 11 24 11H38A7 7 0 0 1 45 18V38A7 7 0 0 1 38 45H10A7 7 0 0 1 3 38V11A6 6 0 0 1 9 5Z" /><path class="mark-line" d="M24 25v4M14 33v-4h20v4" /><g class="mark-cards"><rect x="17.5" y="16.5" width="13" height="8.5" rx="2.5"/><rect x="7.5" y="32" width="13" height="8.5" rx="2.5"/><rect x="27.5" y="32" width="13" height="8.5" rx="2.5"/></g></svg> Gene</div>

      <section v-if="step === 'opening'" class="jf-card" role="status"><p>One moment…</p></section>

      <section v-else-if="step === 'offline'" class="jf-card">
        <h1 ref="heading" tabindex="-1">That didn’t load.</h1>
        <p>Check your connection and try again.</p>
        <button type="button" class="jf-go" @click="open">Try again</button>
      </section>

      <section v-else-if="step === 'closed'" class="jf-card">
        <h1 ref="heading" tabindex="-1">This link isn’t open anymore.</h1>
        <p>If you’ve already made your account, sign in. If not, ask the person who sent it for a new one.</p>
        <a class="jf-go" :href="gene">Sign in</a>
      </section>

      <section v-else-if="step === 'welcome'" class="jf-card">
        <h1 ref="heading" tabindex="-1">Welcome to our family space, {{ who }}.</h1>
        <p>Our tree, our stories and our pictures, for family only. Making your account takes about a minute.</p>
        <button type="button" class="jf-go" @click="go('who')">Make my account</button>
        <button type="button" class="jf-quiet" @click="go('notMe')">I’m not {{ who }}</button>
      </section>

      <section v-else-if="step === 'notMe'" class="jf-card">
        <h1 ref="heading" tabindex="-1">This invite is for {{ who }}.</h1>
        <p>Ask the person who sent it for one of your own.</p>
        <button type="button" class="jf-quiet" @click="go('welcome')">Go back</button>
      </section>

      <form v-else-if="step === 'who'" class="jf-card" @submit.prevent="go('password')">
        <small>Step 1 of 2</small>
        <h1 ref="heading" tabindex="-1">Who’s joining?</h1>
        <label>First and last name<input v-model.trim="name" name="name" required maxlength="120" autocomplete="name" /></label>
        <label>Email<input v-model.trim="email" type="email" name="email" required autocomplete="email" /></label>
        <p v-if="problem" class="jf-problem" role="alert">{{ problem }}</p>
        <button type="submit" class="jf-go">Next</button>
        <button type="button" class="jf-quiet" @click="go('welcome')">Back</button>
      </form>

      <form v-else-if="step === 'password'" class="jf-card" @submit.prevent="join">
        <small>Step 2 of 2</small>
        <h1 ref="heading" tabindex="-1">Choose a password.</h1>
        <p class="jf-check">We’ll email <b>{{ email }}</b> to confirm it’s you. <button type="button" @click="go('who')">Change</button></p>
        <!-- Lets a password manager save the two together. -->
        <input class="jf-hidden" type="email" :value="email" autocomplete="username" tabindex="-1" aria-hidden="true" readonly />
        <label>Password, 8 characters or more<input v-model="password" :type="seen ? 'text' : 'password'" name="password" required minlength="8" maxlength="72" autocomplete="new-password" /></label>
        <label class="jf-show"><input v-model="seen" type="checkbox" /> Show password</label>
        <p v-if="problem" class="jf-problem" role="alert">{{ problem }}</p>
        <button type="submit" class="jf-go" :disabled="busy">{{ busy ? 'One moment…' : 'Make my account' }}</button>
        <button type="button" class="jf-quiet" @click="go('who')">Back</button>
      </form>

      <section v-else class="jf-card">
        <h1 ref="heading" tabindex="-1">Check your email.</h1>
        <p v-if="testFamily">This is the test family, so no email was sent. For real, a link in it opens the family tree.</p>
        <p v-else>We sent a link to <b>{{ email }}</b>. Tap it within an hour and you’re in. If it isn’t there, look in spam.</p>
        <a v-if="testFamily" class="jf-go" :href="gene">Open the family tree</a>
        <template v-else>
          <button type="button" class="jf-quiet" :disabled="busy" @click="resend">Send it again</button>
          <p v-if="again" role="status">{{ again }}</p>
        </template>
      </section>
    </main>
  </v-app>
</template>

<style scoped>
.jf { min-height: 100dvh; padding: 8px; display: flex; flex-direction: column; background: var(--ink); }
.jf-top { display: flex; align-items: center; gap: 10px; padding: 12px 18px 14px; color: white; font-size: 26px; font-weight: 620; letter-spacing: -.075em; }
.jf-card { flex: 1; display: flex; flex-direction: column; align-items: stretch; gap: 18px; padding: 36px max(20px, calc(50% - 230px)) 28px; border-radius: 6px 26px 26px 26px; background: var(--white); font-size: 18px; line-height: 1.45; }
.jf-card h1 { margin: 0; font-size: clamp(32px, 8.4vw, 44px); font-weight: 620; line-height: 1.06; letter-spacing: -.045em; outline: none; overflow-wrap: anywhere; }
.jf-card p { margin: 0; overflow-wrap: anywhere; }
.jf-card small { margin-bottom: -10px; color: var(--muted); font-size: 16px; }
.jf-card label { display: block; font-weight: 580; font-size: 17px; }
.jf-card label input:not([type=checkbox]) { display: block; width: 100%; height: 56px; margin-top: 7px; padding: 0 16px; border: 1.5px solid #8d908a; border-radius: 14px; background: white; font-size: 19px; }
.jf-card .jf-show { display: flex; align-items: center; gap: 10px; min-height: 44px; margin-top: -8px; font-weight: 450; }
.jf-show input { width: 22px; height: 22px; accent-color: var(--blue); }
.jf-go, .jf-quiet { display: grid; place-items: center; min-height: 58px; padding: 0 22px; border-radius: 30px; font-size: 20px; font-weight: 600; text-decoration: none; cursor: pointer; }
.jf-go { margin-top: 8px; background: var(--blue); color: white; }
.jf-go:disabled { opacity: .6; }
.jf-quiet { background: #e9e9e3; color: var(--ink); }
.jf-check button { min-height: 32px; padding: 0 4px; font-weight: 600; text-decoration: underline; text-underline-offset: 3px; cursor: pointer; }
.jf-problem { color: #a3210f; font-weight: 600; }
.jf-hidden { position: absolute; width: 1px; height: 1px; opacity: 0; pointer-events: none; }
.jf-card :is(a, button, input):focus-visible { outline: 3px solid #5984ec; outline-offset: 2px; }
</style>
