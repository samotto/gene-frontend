<script setup lang="ts">
// Texting someone: a question, or an invite to a simple or full account. Write it, say which number, and the phone's
// own messages app opens. From the Stories tab it goes straight to a question.
import { computed, nextTick, onMounted, ref } from 'vue'
import { useDataStore } from '../src/stores/data'
import type { Person } from '../src/types/models'
import { addAsk, addInvite, asksFor, dialable, dropAsk, first, forgetPhone, ideas, inviteText, invitesFor, learnCall, message, opening, phoneOf, setPhone, smsUrl, tidy, titleFrom, type Ask } from './asks'
import { testFamily } from './mode'
import { canInvite, canInviteFull, linkUrl, linksWork, type Scope } from './links'
import { toldAbout } from './stories'

/** What can be picked first: any of the three, or only the two kinds of account. */
type Choice = 'all' | 'invite'
const props = defineProps<{ person: Person, me?: string, again?: Ask, choose?: Choice, first?: string }>()
const emit = defineEmits<{ done: [] }>()
const data = useDataStore()
const who = computed(() => first(props.person))

const kind = ref<Scope>('answer')
const kinds: { scope: Scope, title: string, note: string }[] = [
  { scope: 'answer', title: 'A question', note: 'They answer that one question. No account.' },
  { scope: 'simple', title: 'A simple account', note: 'Opens the simple page as them. They can add stories, pictures and people, but can’t change what’s there. You can turn it off.' },
  { scope: 'full', title: 'A full account', note: 'Their own sign-in to the whole tree. They can add to it, but not change what’s there.' },
]
/** An invite is only a link, so until links exist it can be read but not sent. */
const sendable = computed(() => kind.value === 'answer' || linksWork)
const offered = computed(() => kinds.filter(k => k.scope === 'answer' ? props.choose === 'all' : k.scope === 'simple' ? canInvite : canInviteFull))
const invites = computed(() => invitesFor(props.person.id))
const turning = ref('')
async function turnOff(id: string) {
  if (turning.value !== id) return void (turning.value = id)
  await dropAsk(id).catch(() => { problem.value = 'Couldn’t turn that off. Try again.' })
  turning.value = ''
}
function start(scope: Scope) { kind.value = scope; own.value = undefined; problem.value = ''; step.value = 'write' }

const list = computed(() => {
  const told = new Set(toldAbout(props.person.id, data.persons).map(t => t.story.title)), waiting = new Set(asksFor(props.person.id).map(a => a.ask))
  return ideas(props.person, data.persons, data.events, props.me ?? '').filter(i => !told.has(i.title) && !waiting.has(i.ask))
})
const typed = ref(props.again?.ask ?? props.first ?? list.value[0]?.ask ?? '')
const ask = computed(() => tidy(typed.value))
/** The text as it will be sent, until someone rewrites it. */
const own = ref<string>()
const text = computed({ get: () => own.value ?? (kind.value !== 'answer' ? inviteText(props.person, kind.value) : props.again && !linksWork ? `No rush, but I’d still love to hear the story of ${ask.value}.` : message(props.person, ask.value, linksWork)), set: t => { own.value = t } })
function pick(idea: string) { typed.value = idea; own.value = undefined }

const step = ref<'choose' | 'write' | 'phone' | 'sent'>(props.choose ? 'choose' : 'write')
const phone = ref(phoneOf(props.person.id))
const entry = ref('')
const problem = ref('')
const busy = ref(false)
const link = ref('')
const sms = ref('')
const numberField = ref<HTMLInputElement>()
function askNumber() {
  entry.value = phone.value
  problem.value = ''
  step.value = 'phone'
  nextTick(() => numberField.value?.focus())
}
function next() {
  problem.value = ''
  if (kind.value === 'answer' && !ask.value) return void (problem.value = 'Finish the question first.')
  if (!text.value.trim()) own.value = undefined
  if (!testFamily && !phone.value) return askNumber()
  void send()
}
function useNumber() {
  const number = dialable(entry.value)
  if (!number) return void (problem.value = 'Check the number. It needs at least 7 digits.')
  phone.value = entry.value.trim()
  setPhone(props.person.id, phone.value)
  void send()
}
function forget() {
  forgetPhone(props.person.id)
  phone.value = entry.value = ''
  numberField.value?.focus()
}
async function send() {
  if (busy.value) return
  problem.value = ''
  let words = text.value.trim()
  // A link is never shown twice, so asking again makes a new one and closes the old.
  if (!props.again || linksWork) {
    busy.value = true
    try {
      if (kind.value !== 'answer') {
        link.value = linkUrl(kind.value, await addInvite(props.person, kind.value))
        words += ' ' + link.value
      } else {
      const idea = props.again ?? list.value.find(i => i.ask === ask.value) ?? { ask: ask.value, title: titleFrom(ask.value, who.value, props.me ?? ''), with: [] }
      const { token } = await addAsk(props.person, idea)
      if (props.again) await dropAsk(props.again.id).catch(() => {})
      if (token) { link.value = linkUrl('answer', token); words += ' ' + link.value }
      }
    } catch { return void (problem.value = 'Couldn’t make the link. Check your connection and try again.') } finally { busy.value = false }
    if (own.value && !props.again) learnCall(props.person, own.value)
  }
  step.value = 'sent'
  // The made-up family has nobody to text, and its links only work in this browser.
  if (!testFamily) {
    sms.value = smsUrl(dialable(phone.value), words)
    location.href = sms.value
  }
}
const heading = ref<HTMLElement>()
onMounted(() => heading.value?.focus({ preventScroll: true }))
/** Steps back one thing. False means leaving is the next step. */
function escape() {
  if (step.value === 'phone') step.value = 'write'
  else if (step.value === 'write' && props.choose) step.value = 'choose'
  else return false
  problem.value = ''
  return true
}
defineExpose({ escape })
</script>

<template>
  <div class="st-one as">
    <div class="st-bar">
      <button v-if="step !== 'sent'" type="button" class="pill st-back" @click="escape() || emit('done')"><i class="mdi mdi-arrow-left" /> Back</button>
    </div>

    <div v-if="step === 'choose'" class="st-sheet">
      <h2 ref="heading" tabindex="-1">{{ choose === 'invite' ? 'Invite' : 'Text' }} {{ who }}</h2>
      <div class="as-kinds">
        <button v-for="k in offered" :key="k.scope" type="button" @click="start(k.scope)">
          <strong>{{ k.title }}</strong><small>{{ k.note }}</small><em v-if="k.scope !== 'answer' && !linksWork">Not ready to send yet</em><i class="mdi mdi-arrow-right" />
        </button>
      </div>
      <ul v-if="invites.length" class="as-invites" :aria-label="'Invites to ' + who">
        <li v-for="i in invites" :key="i.id"><span>{{ i.scope === 'simple' ? 'Simple account' : 'Full account' }}, {{ i.status === 'joined' ? 'in use' : 'not opened yet' }}</span><button type="button" class="pill" @click="turnOff(i.id)">{{ turning === i.id ? 'Yes, turn it off' : 'Turn off' }}</button></li>
      </ul>
      <p v-if="problem" class="as-problem" role="alert">{{ problem }}</p>
    </div>

    <form v-else-if="step === 'write'" class="st-sheet" @submit.prevent="next">
      <h2 ref="heading" tabindex="-1">{{ kind !== 'answer' ? 'Invite ' + who : again ? 'Remind ' + who : 'Ask ' + who }}</h2>
      <p v-if="kind !== 'answer'" class="as-note">{{ kinds.find(k => k.scope === kind)!.note }}</p>
      <template v-else-if="!again">
        <label class="as-q"><span>{{ opening(person) }}, tell me the story of</span><textarea v-model="typed" name="ask" rows="1" maxlength="160" placeholder="the time…" @input="own = undefined" @keydown.enter.prevent /></label>
        <div class="st-row as-ideas"><button v-for="i in list.filter(i => i.ask !== ask).slice(0, 5)" :key="i.ask" type="button" class="pill" @click="pick(i.ask)">{{ i.ask }}</button></div>
      </template>
      <label class="as-text"><span>The text {{ who }} will get from you</span><textarea v-model="text" name="ask-text" rows="3" :readonly="!sendable" /></label>
      <p v-if="problem" class="as-problem" role="alert">{{ problem }}</p>
      <p v-if="!sendable" class="as-later"><b>This can’t be sent yet.</b> Inviting people by text is coming soon. You can already text them a question.</p>
      <div v-else class="as-go">
        <button type="submit" class="pill accent" :disabled="busy"><i class="mdi mdi-message-outline" /> {{ busy ? 'One moment…' : 'Text it to ' + who }}</button>
        <p v-if="phone">To {{ phone }} <button type="button" @click="askNumber">Change</button></p>
      </div>
    </form>

    <form v-else-if="step === 'phone'" class="st-sheet" @submit.prevent="useNumber">
      <h2>What’s {{ who }}’s number?</h2>
      <label class="as-phone"><span class="sr-only">Phone number</span><input ref="numberField" v-model="entry" name="ask-phone" type="tel" inputmode="tel" autocomplete="off" placeholder="555 555 0123" /></label>
      <p class="as-note">It’s kept on this device so you’re only asked once. It isn’t added to the tree, so the family can’t see it.</p>
      <p v-if="problem" class="as-problem" role="alert">{{ problem }}</p>
      <div class="as-go">
        <button type="submit" class="pill accent" :disabled="busy">Open Messages <i class="mdi mdi-arrow-right" /></button>
        <button v-if="phone" type="button" class="pill" @click="forget">Forget this number</button>
      </div>
    </form>

    <div v-else class="st-sheet" role="status">
      <h2>{{ testFamily && link ? kind === 'answer' ? who + ' has a link to answer' : who + '’s invite is ready' : 'Now press send in Messages' }}</h2>
      <p class="as-note">{{ testFamily && link ? 'This is the made-up family, so nothing was texted.' + (kind === 'answer' ? ' Open the link yourself to answer as ' + who + '.' : kind === 'simple' ? ' Open the link yourself to see what ' + who + ' would.' : '') : link ? 'Send the message in Messages. The link is ready to use.' : 'When ' + who + ' texts back, come here and add the answer. It becomes ' + who + '’s story.' }}</p>
      <div class="as-go">
        <a v-if="testFamily && link && kind !== 'full'" class="pill accent" :href="link" target="_blank">Open {{ who }}’s link <i class="mdi mdi-arrow-right" /></a>
        <button type="button" class="pill" :class="{ accent: !link || kind === 'full' }" @click="emit('done')">Done</button>
        <a v-if="sms" class="pill" :href="sms">Open Messages again</a>
      </div>
    </div>
  </div>
</template>
