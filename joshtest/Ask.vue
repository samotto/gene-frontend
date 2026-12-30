<script setup lang="ts">
// Prepare a question or invitation and let the sender choose how to share it.
import { computed, onMounted, ref } from 'vue'
import { useDataStore } from '../src/stores/data'
import type { Person } from '../src/types/models'
import { addAsk, addInvite, asksFor, dropAsk, first, ideas, inviteText, invitesFor, learnCall, message, opening, tidy, titleFrom, type Ask } from './asks'
import { testFamily } from './mode'
import { canInvite, canInviteFull, linkUrl, linksWork, type Scope } from './links'
import { toldAbout } from './stories'

/** What can be picked first: a question or an invite, or only the kinds of invite. */
type Choice = 'all' | 'invite'
const props = defineProps<{ person: Person, me?: string, again?: Ask, choose?: Choice, first?: string }>()
const emit = defineEmits<{ done: [] }>()
const data = useDataStore()
const who = computed(() => first(props.person))

/** Only an Owner can give account access, so anyone else with no invite sent yet has nothing to choose. */
const straight = props.choose === 'invite' && canInvite && !canInviteFull && !invitesFor(props.person.id).length
const kind = ref<Scope>(straight ? 'simple' : 'answer')
const kinds: { scope: Scope, title: string, note: string }[] = [
  { scope: 'answer', title: 'A question', note: 'They answer that one question. No account.' },
  { scope: 'simple', title: 'Simplified access', note: 'Opens the simple page on their device. No password.' },
  { scope: 'full', title: 'Account access', note: 'They make an email and password for the full site.' },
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

const step = ref<'choose' | 'write' | 'sent'>(props.choose && !straight ? 'choose' : 'write')
const problem = ref('')
const busy = ref(false)
const link = ref('')
const outgoing = ref('')
const copied = ref(false)
const canShare = typeof navigator.share === 'function'
async function share() {
  if (!canShare) return
  problem.value = ''
  try { await navigator.share({ text: outgoing.value }) }
  catch (err) {
    if (!(err instanceof DOMException && err.name === 'AbortError')) problem.value = 'Choose Share again or copy the message below.'
  }
}
async function copy() {
  try { await navigator.clipboard.writeText(outgoing.value); copied.value = true }
  catch { problem.value = 'Select the message below and copy it manually.' }
}
function next() {
  problem.value = ''
  if (kind.value === 'answer' && !ask.value) return void (problem.value = 'Finish the question first.')
  if (!text.value.trim()) own.value = undefined
  void send()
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
  if (!testFamily) {
    outgoing.value = words
    if (canShare && navigator.userActivation?.isActive !== false) await share()
  }
}
const heading = ref<HTMLElement>()
onMounted(() => heading.value?.focus({ preventScroll: true }))
/** Steps back one thing. False means leaving is the next step. */
function escape() {
  if (step.value === 'write' && props.choose && !straight) step.value = 'choose'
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
        <li v-for="i in invites" :key="i.id"><span>{{ i.scope === 'simple' ? 'Simplified access' : 'Account access' }}, {{ i.status === 'joined' ? 'in use' : 'not opened yet' }}</span><button type="button" class="pill" @click="turnOff(i.id)">{{ turning === i.id ? 'Yes, turn it off' : 'Turn off' }}</button></li>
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
        <button type="submit" class="pill accent" :disabled="busy"><i class="mdi mdi-message-outline" /> {{ busy ? 'One moment…' : 'Share with ' + who }}</button>
      </div>
    </form>


    <div v-else class="st-sheet" role="status">
      <h2>{{ testFamily ? 'Test link ready' : 'Share with ' + who }}</h2>
      <p class="as-note" v-if="testFamily">This link works only in this browser. Nothing was sent.</p>
      <template v-else>
        <p class="as-note">Choose a recipient in your sharing app, or copy the message.</p>
        <textarea class="as-text" aria-label="Message to share" :value="outgoing" readonly rows="5" @focus="($event.target as HTMLTextAreaElement).select()" />
        <p v-if="problem" role="alert">{{ problem }}</p>
      </template>
      <div class="as-go">
        <button v-if="!testFamily && canShare" type="button" class="pill accent" @click="share">Share</button>
        <button v-if="!testFamily" type="button" class="pill" @click="copy">{{ copied ? 'Copied' : 'Copy message' }}</button>
        <a v-if="testFamily && link" class="pill accent" :href="link" target="_blank">Open {{ who }}’s link <i class="mdi mdi-arrow-right" /></a>
        <button type="button" class="pill" :class="{ accent: !link }" @click="emit('done')">Done</button>
      </div>
    </div>
  </div>
</template>
