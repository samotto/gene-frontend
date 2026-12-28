<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import { useDataStore } from '../src/stores/data'
import type { Person } from '../src/types/models'
import Avatar from './Avatar.vue'
import Ask from './Ask.vue'
import { asksFor, canAsk, dropAsk, loadAsks, question, type Ask as Asked } from './asks'
import http from '../src/api/http'
import { linksWork } from './links'
import Inline from './Inline.vue'
import PersonPick from './PersonPick.vue'
import StoryPhoto from './StoryPhoto.vue'
import { ACCEPT, contentUrl, failure, isImage, listFiles, shrink, uploadFile, type FileItem } from './files'
import { name } from './names'
import { cleanTitle, cover, heading, markRead, missing, storiesOn, storyLink, toldAbout, type Story, type Told } from './stories'

const props = defineProps<{ person: Person, canEdit: boolean, contributor?: boolean, me?: string, shown: boolean, moments: [key: string, label: string][], queue?: Told }>()
const emit = defineEmits<{ open: [person: Person], back: [], home: [], turn: [told: Told], added: [item: FileItem] }>()
/** True while a story fills the page, so the folder hides its own buttons. */
const reading = defineModel<boolean>('reading', { required: true })
const dirty = defineModel<boolean>('dirty', { required: true })
const data = useDataStore()
const first = (p: Person) => p.first_name || p.nickname || name(p)
const find = (id: string) => data.persons.find(p => p.id === id)
const told = computed(() => toldAbout(props.person.id, data.persons))

/** The story being written, if any: a copy, saved only on Save. */
type Draft = Omit<Story, 'photos' | 'with' | 'by'> & { photos: string[], with: string[], by: string }
const draft = ref<Draft>()

// ---- Reading: the whole story on one page ----
const openId = ref('')
const from = ref<'shelf' | 'details' | 'news'>('shelf')
const current = computed(() => told.value.find(t => t.story.id === openId.value))
const owner = computed(() => (current.value ? find(current.value.owner.id) : undefined) ?? props.person)
const view = computed<Story | undefined>(() => draft.value ?? current.value?.story)
const people = computed(() => [owner.value.id, ...(view.value?.with ?? [])].filter((id, i, all) => all.indexOf(id) === i).map(find).filter((p): p is Person => !!p))
const next = computed(() => {
  const i = told.value.findIndex(t => t.story.id === openId.value)
  return told.value.length > 1 && i >= 0 ? told.value[(i + 1) % told.value.length].story : undefined
})
const moment = computed(() => props.moments.find(([key]) => key === view.value?.event)?.[1])
const photos = computed(() => (view.value?.photos ?? []).filter(id => !missing.has(id)))
/** A sentence or two is set larger, so a very short story still looks finished. */
const brief = computed(() => (view.value?.text.length ?? 0) < 180)
const sheet = ref<HTMLElement>()

// ---- Asking them for one, by text ----
/** The question being written, if any. `again` is one already sent. */
const query = ref<{ again?: Asked, choose?: 'all' | 'invite', first?: string }>()
const askView = ref<InstanceType<typeof Ask>>()
const askable = computed(() => props.canEdit && canAsk(props.person) && name(props.person) !== props.me)
const waiting = computed(() => askable.value ? asksFor(props.person.id) : [])
/** The sent question that the story being written answers. */
let answering = ''
function ask(how: NonNullable<typeof query.value> = {}) {
  if (dirty.value || !askable.value) return
  draft.value = undefined
  openId.value = ''
  query.value = how
}
function answer(a: Asked) {
  begin({ id: crypto.randomUUID(), title: a.title, by: name(props.person), date: '', with: [...a.with], text: '', photos: [], ...(props.me ? { asked: { by: props.me, question: question(a.ask) } } : {}) })
  answering = a.id
  nextTick(() => sheet.value?.querySelector<HTMLElement>('[data-name="story-text"]')?.focus())
}
const unasking = ref('')
async function unask(a: Asked) {
  if (a.status === 'waiting' && unasking.value !== a.id) return void (unasking.value = a.id)
  await dropAsk(a.id).catch(() => {})
  unasking.value = ''
}
const days = (at: string) => { const n = Math.floor((Date.now() - Date.parse(at)) / 864e5); return n < 1 ? 'today' : n < 2 ? 'yesterday' : n + ' days ago' }
// An answer can arrive while this page is open, usually while the reader is in another app.
async function look() {
  if (!linksWork || !askable.value || document.visibilityState !== 'visible') return
  const before = waiting.value.length
  await loadAsks()
  if (waiting.value.length < before && !draft.value) await data.loadAllData().catch(() => {})
}
onMounted(() => { void look(); document.addEventListener('visibilitychange', look); window.addEventListener('focus', look) })
onBeforeUnmount(() => { document.removeEventListener('visibilitychange', look); window.removeEventListener('focus', look) })

watch(() => !!view.value || !!query.value, on => { reading.value = on })
const top = () => nextTick(() => { sheet.value?.scrollTo(0, 0); sheet.value?.focus({ preventScroll: true }) })
function open(id: string, source: 'shelf' | 'details' | 'news' = 'shelf') {
  // A story still being written is never thrown away by opening another.
  if (dirty.value) return
  draft.value = query.value = undefined
  if (!view.value) from.value = source
  openId.value = id
  markRead(id)
  top()
}
function shut() {
  draft.value = undefined
  openId.value = ''
  asking.value = false
  if (from.value === 'details') emit('back')
  if (from.value === 'news') emit('home')
  from.value = 'shelf'
}
onBeforeUnmount(() => { reading.value = dirty.value = false })

// ---- Writing: the same page, typed on directly ----
const fresh = ref('')
const saving = ref(false)
const problem = ref('')
const asking = ref(false)
const sure = ref(false)
let before = ''
const mark = () => JSON.stringify(draft.value ?? null)
watch(() => mark(), now => { dirty.value = !!draft.value && now !== before; problem.value = '' }, { flush: 'sync' })
function begin(story: Draft) {
  before = JSON.stringify(story)
  answering = ''
  draft.value = story
  problem.value = ''
  asking.value = sure.value = false
  choosing.value = false
}
function start() {
  const title = cleanTitle(fresh.value)
  begin({ id: crypto.randomUUID(), title, by: props.me ?? '', date: new Date().toISOString(), with: [], text: '', photos: [] })
  if (title) dirty.value = true
  nextTick(() => sheet.value?.querySelector<HTMLElement>(`[data-name="${title ? 'story-text' : 'story-title'}"]`)?.focus())
}
function edit() {
  const s = current.value?.story
  if (s) begin({ ...s, by: s.by ?? '', with: [...(s.with ?? [])], photos: [...(s.photos ?? [])] })
}
async function keep(stories: Story[]) {
  saving.value = true
  problem.value = ''
  try {
    if (props.contributor) {
      const story = stories.find(s => s.id === draft.value?.id)
      if (!story) return false
      await http.post('/family/person/' + owner.value.id + '/stories', story)
      await data.loadAllData()
    } else await data.savePerson({ ...owner.value, stories })
    return true
  } catch { problem.value = 'Couldn’t save. Check your connection and try again.'; return false } finally { saving.value = false }
}
async function save() {
  const d = draft.value
  if (!d) return
  const title = cleanTitle(d.title)
  if (!title) return void (problem.value = 'Finish the title first.')
  const text = d.text.trim()
  if (!text && !d.photos.length) return void (problem.value = 'Write what happened first. A sentence is enough.')
  // A new story is dated when it's saved, not when it was started, so nobody misses one that took a week to write.
  const known = storiesOn(owner.value).some(s => s.id === d.id)
  const story: Story = { id: d.id, title, date: known ? d.date : new Date().toISOString(), text, ...(d.asked ? { asked: d.asked } : {}), ...(d.by.trim() ? { by: d.by.trim() } : {}), ...(d.with.length ? { with: d.with } : {}), ...(d.photos.length ? { photos: d.photos } : {}), ...(d.quiet ? { quiet: true } : {}), ...(d.event ? { event: d.event } : {}) }
  const list = storiesOn(owner.value)
  if (!await keep(list.some(s => s.id === d.id) ? list.map(s => s.id === d.id ? story : s) : [...list, story])) return
  if (answering) await dropAsk(answering).catch(() => {})
  answering = ''
  fresh.value = ''
  openId.value = d.id
  markRead(d.id)
  draft.value = undefined
  top()
}
async function remove() {
  if (!sure.value) return void (sure.value = true)
  if (await keep(storiesOn(owner.value).filter(s => s.id !== openId.value))) shut()
}
function cancel() {
  if (dirty.value && !asking.value) return void (asking.value = true)
  asking.value = false
  if (openId.value) { draft.value = undefined; top() } else shut()
}

// Photos come from the files of the person the story is kept with; a new one is added there.
const choosing = ref(false)
const theirs = ref<FileItem[]>([])
const thumbs = reactive<Record<string, string>>({})
const picker = ref<HTMLInputElement>()
async function choose() {
  choosing.value = !choosing.value
  if (!choosing.value) return
  try {
    theirs.value = (await listFiles(owner.value.id)).filter(isImage).reverse()
    for (const item of theirs.value) contentUrl(owner.value.id, item.id).then(url => { thumbs[item.id] = url }).catch(() => {})
  } catch { theirs.value = [] }
}
function place(id: string) {
  if (draft.value && !draft.value.photos.includes(id)) draft.value.photos.push(id)
  choosing.value = false
}
async function upload() {
  const file = picker.value?.files?.[0]
  if (!file || !draft.value) return
  saving.value = true
  problem.value = ''
  try {
    const item = await uploadFile(owner.value.id, await shrink(file, file.name, 1600))
    if (owner.value.id === props.person.id) emit('added', item)
    place(item.id)
  } catch (err) { problem.value = failure(err, 'Couldn’t add that photo.') } finally { saving.value = false; if (picker.value) picker.value.value = '' }
}

// Sends a link to this story with the device's own share sheet, or copies it where there isn't one.
const sent = ref('')
let sentTimer = 0
async function send() {
  const story = current.value?.story
  if (!story) return
  const url = storyLink(story.id), text = heading(story)
  sent.value = ''
  clearTimeout(sentTimer)
  try {
    if (navigator.share && matchMedia('(pointer: coarse)').matches) return void await navigator.share({ title: text, text, url })
    await navigator.clipboard.writeText(text + '\n' + url)
    sent.value = 'Link copied. Paste it in a message.'
    sentTimer = window.setTimeout(() => { sent.value = '' }, 4000)
  } catch (err) {
    if ((err as Error)?.name !== 'AbortError') sent.value = 'Copy this link: ' + url
  }
}
watch(openId, () => { sent.value = '' })

/** Steps back one thing. False means there was nothing here to step back from. */
function escape() {
  if (query.value) {
    if (!askView.value?.escape()) query.value = undefined
    return true
  }
  if (!view.value) return false
  if (asking.value) asking.value = false
  else if (choosing.value) choosing.value = false
  else if (draft.value) cancel()
  else shut()
  return true
}
defineExpose({ open, escape, ask })
</script>

<template>
  <Ask v-if="query" ref="askView" :person="person" :me="me" :again="query.again" :choose="query.choose" :first="query.first" @done="query = undefined" />
  <div v-else-if="!view" class="st-shelf">
    <h2>{{ first(person) }}’s stories</h2>
    <p>{{ told.length ? told.length + (told.length === 1 ? ' story' : ' stories') + ' so far' : 'Nobody has told one yet' }}</p>
    <button v-if="askable" type="button" class="as-card" @click="ask()"><b>Ask {{ first(person) }} for a story<small>Text a question. No account needed.</small></b><i class="mdi mdi-message-outline" /></button>
    <ul v-if="waiting.length" class="as-waiting" aria-label="Questions you sent">
      <li v-for="a in waiting" :key="a.id">
        <p><strong>You asked {{ first(person) }} for the story of {{ a.ask }}</strong><small>{{ a.status === 'declined' ? first(person) + ' would rather not tell this one' : 'Sent ' + days(a.at) + '. No answer yet.' }}</small></p>
        <div class="st-row">
          <button v-if="a.status === 'waiting'" type="button" class="pill accent" @click="answer(a)">Add {{ first(person) }}’s answer</button>
          <button v-if="a.status === 'waiting'" type="button" class="pill" @click="ask({ again: a })">Text again</button>
          <button type="button" class="pill" @click="unask(a)">{{ a.status === 'declined' ? 'OK' : unasking === a.id ? 'Yes, take it back' : 'Cancel' }}</button>
        </div>
      </li>
    </ul>
    <ul>
      <li v-for="{ story, owner: o } in told" :key="story.id">
        <button type="button" class="st-cover" :class="{ pictured: cover(story) }" @click="open(story.id)">
          <StoryPhoto v-if="cover(story)" :id="cover(story)!" :owner="o.id" />
          <span><strong>{{ heading(story) }}</strong><small v-if="story.by">Told by {{ story.by }}</small></span>
        </button>
      </li>
      <li v-if="canEdit || contributor">
        <form class="st-cover blank" @submit.prevent="start">
          <label><strong>The story of</strong><textarea v-model="fresh" name="story-start" rows="3" placeholder="the time…" @keydown.enter.prevent="start" /></label>
          <button type="submit" class="pill accent">Start it</button>
        </form>
      </li>
    </ul>
  </div>

  <div v-else class="st-one">
    <div class="st-bar">
      <template v-if="draft">
        <button type="button" class="pill" :disabled="saving" @click="cancel">Cancel</button>
        <button type="button" class="pill accent" :disabled="saving" @click="save">{{ saving ? 'Saving…' : 'Save story' }}</button>
      </template>
      <template v-else>
        <button type="button" class="pill st-back" @click="shut"><i class="mdi mdi-arrow-left" /> {{ from === 'details' ? 'Details' : from === 'news' ? 'Back' : 'All stories' }}</button>
        <button type="button" class="pill st-send" aria-label="Send to family" @click="send"><i class="mdi mdi-share-variant-outline" /> <span>Send to family</span><small>Send</small></button>
        <button v-if="canEdit" type="button" class="pill" @click="edit"><i class="mdi mdi-pencil-outline" /> Edit</button>
      </template>
    </div>

    <p v-if="sent" class="st-sent" role="status">{{ sent }}</p>
    <article ref="sheet" class="st-sheet" :class="{ pictured: photos.length }" tabindex="-1">
      <div class="st-words">
        <p v-if="view.asked" class="st-asked">{{ view.asked.by === me ? 'You' : view.asked.by }} asked: {{ view.asked.question }}</p>
        <h2>The story of <Inline v-if="draft" v-model="draft.title" name="story-title" placeholder="the time…" label="Story title" /><template v-else>{{ view.title }}</template></h2>
        <p v-if="draft" class="st-by">Told by <Inline v-model="draft.by" name="story-by" placeholder="who?" label="Told by" /></p>
        <p v-else-if="view.by || moment" class="st-by">{{ [view.by && 'Told by ' + view.by, moment].filter(Boolean).join(' · ') }}</p>
        <div class="st-text" :class="{ brief }"><Inline v-if="draft" v-model="draft.text" name="story-text" multiline placeholder="Write what happened. A sentence is enough." label="The story" /><template v-else>{{ view.text }}</template></div>
      </div>

      <div v-if="photos.length || draft" class="st-photos">
        <figure v-for="id in photos" :key="id">
          <StoryPhoto :id="id" :owner="owner.id" />
          <button v-if="draft" type="button" class="circle" aria-label="Take out this photo" title="Take out this photo" @click="draft.photos = draft.photos.filter(x => x !== id)"><i class="mdi mdi-close" /></button>
        </figure>
        <button v-if="draft" type="button" class="pill" @click="choose"><i class="mdi mdi-image-outline" /> Add a photo</button>
        <div v-if="choosing" class="st-pick" role="group" aria-label="Choose a photo">
          <button type="button" class="pill" :disabled="saving" @click="picker?.click()"><i class="mdi mdi-tray-arrow-up" /> {{ saving ? 'Adding…' : 'Upload a photo' }}</button>
          <button type="button" class="circle" aria-label="Close" @click="choosing = false"><i class="mdi mdi-close" /></button>
          <ul v-if="theirs.length"><li v-for="item in theirs" :key="item.id"><button type="button" :aria-label="'Use ' + item.filename" @click="place(item.id)"><img v-if="thumbs[item.id]" :src="thumbs[item.id]" alt="" /></button></li></ul>
        </div>
      </div>

      <footer class="st-foot">
        <div class="st-row">
          <span class="st-label">Who’s in it</span>
          <template v-for="p in people" :key="p.id">
            <span v-if="draft" class="pill st-who"><Avatar :person="p" />{{ first(p) }}<button v-if="p.id !== owner.id" type="button" :aria-label="'Take out ' + name(p)" @click="draft.with = draft.with.filter(id => id !== p.id)"><i class="mdi mdi-close" /></button></span>
            <button v-else type="button" class="pill st-who" :disabled="p.id === person.id" @click="emit('open', p)"><Avatar :person="p" />{{ first(p) }}</button>
          </template>
          <PersonPick v-if="draft" class="pill st-add" name="story-with" :near="person" :except="people.map(p => p.id)" @update:model-value="draft.with.push($event)"><i class="mdi mdi-plus" /> Add someone</PersonPick>
        </div>
        <details v-if="draft" class="st-more">
          <summary>More options</summary>
          <label class="st-when">Goes with<select v-model="draft.event" name="story-event"><option :value="undefined">Nothing on the timeline</option><option v-for="[key, label] in moments" :key="key" :value="key">{{ label }}</option><option v-if="draft.event && !moment" :value="draft.event">An event on someone else’s timeline</option></select></label>
          <label class="st-quiet"><input v-model="draft.quiet" type="checkbox" name="story-quiet" /> <span>Don’t announce this one<small>For anything private or sad. It stays in Stories, but not on the New page or the top of Details.</small></span></label>
          <button v-if="openId" type="button" class="pill danger" :class="{ sure }" :disabled="saving" @click="remove"><i class="mdi mdi-trash-can-outline" /> {{ sure ? 'Yes, delete this story' : 'Delete this story' }}</button>
        </details>
        <button v-else-if="from === 'news' && queue" type="button" class="st-next" @click="emit('turn', queue)"><small>Next new story</small><strong>{{ heading(queue.story) }} <i class="mdi mdi-arrow-right" /></strong></button>
        <button v-else-if="next && from !== 'news'" type="button" class="st-next" @click="open(next.id)"><small>Next about {{ first(person) }}</small><strong>{{ heading(next) }} <i class="mdi mdi-arrow-right" /></strong></button>
      </footer>
    </article>

    <input ref="picker" class="files-input" type="file" tabindex="-1" aria-label="Upload a photo" :accept="ACCEPT.replace(',application/pdf', '')" @change="upload" />
    <div v-if="asking" class="pf-ask" role="alertdialog" aria-label="Unsaved story">
      <p>This story isn’t saved.</p>
      <button type="button" class="pill danger" @click="cancel">Discard</button>
      <button type="button" class="pill" @click="asking = false">Keep writing</button>
    </div>
    <p v-else-if="problem" class="pf-ask" role="alert">{{ problem }}</p>
  </div>
</template>
