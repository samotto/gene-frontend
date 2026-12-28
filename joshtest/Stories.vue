<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import { useDataStore } from '../src/stores/data'
import type { Person } from '../src/types/models'
import Avatar from './Avatar.vue'
import Inline from './Inline.vue'
import StoryPhoto from './StoryPhoto.vue'
import { ACCEPT, contentUrl, failure, isImage, listFiles, shrink, uploadFile, type FileItem } from './files'
import { name, option } from './names'
import { cleanTitle, heading, markRead, missing, storiesOn, toldAbout, type Story, type StoryPage } from './stories'

const props = defineProps<{ person: Person, canEdit: boolean, me?: string, shown: boolean, moments: [key: string, label: string][] }>()
const emit = defineEmits<{ open: [person: Person], back: [], added: [item: FileItem] }>()
/** True while a story fills the page, so the folder hides its own buttons. */
const reading = defineModel<boolean>('reading', { required: true })
const dirty = defineModel<boolean>('dirty', { required: true })
const data = useDataStore()
const first = (p: Person) => p.first_name || p.nickname || name(p)
const find = (id: string) => data.persons.find(p => p.id === id)
const told = computed(() => toldAbout(props.person.id, data.persons))

/** The story being written, if any: a copy, saved only on Save. */
type DraftPage = StoryPage & { key: string, text: string, more: string }
type Draft = Omit<Story, 'pages' | 'with' | 'by'> & { pages: DraftPage[], with: string[], by: string }
const draft = ref<Draft>()

// ---- Reading: one page at a time, turned by swiping, the arrows or the keyboard ----
const openId = ref('')
const from = ref<'shelf' | 'details'>('shelf')
const current = computed(() => told.value.find(t => t.story.id === openId.value))
const owner = computed(() => (current.value ? find(current.value.owner.id) : undefined) ?? props.person)
const view = computed<Story | undefined>(() => draft.value ?? current.value?.story)
const people = computed(() => [owner.value.id, ...(view.value?.with ?? [])].filter((id, i, all) => all.indexOf(id) === i).map(find).filter((p): p is Person => !!p))
const next = computed(() => {
  const i = told.value.findIndex(t => t.story.id === openId.value)
  return told.value.length > 1 && i >= 0 ? told.value[(i + 1) % told.value.length].story : undefined
})
const moment = computed(() => props.moments.find(([key]) => key === view.value?.event)?.[1])
const has = (photo?: string) => !!photo && !missing.has(photo)
const book = ref<HTMLElement>()
const at = ref(0)
const count = computed(() => (view.value?.pages.length ?? 0) + 2)
const turned = () => { if (book.value?.clientWidth) at.value = Math.round(book.value.scrollLeft / book.value.clientWidth) }
function turn(to: number, smooth = true) {
  const el = book.value
  if (!el) return
  const quiet = !smooth || matchMedia('(prefers-reduced-motion: reduce)').matches
  el.scrollTo({ left: Math.max(0, Math.min(count.value - 1, to)) * el.clientWidth, behavior: quiet ? 'instant' : 'smooth' })
}
watch(() => !!view.value, on => { reading.value = on })
function open(id: string, source: 'shelf' | 'details' = 'shelf') {
  // A story still being written is never thrown away by opening another.
  if (dirty.value) return
  draft.value = undefined
  if (!view.value) from.value = source
  openId.value = id
  markRead(id)
  at.value = 0
  nextTick(() => { turn(0, false); book.value?.focus({ preventScroll: true }) })
}
function shut() {
  draft.value = undefined
  openId.value = ''
  asking.value = false
  if (from.value === 'details') emit('back')
  from.value = 'shelf'
}
function keys(event: KeyboardEvent) {
  if (!view.value || !props.shown || (event.target as HTMLElement).closest('[contenteditable], input, textarea, select')) return
  if (event.key === 'ArrowRight') turn(at.value + 1)
  else if (event.key === 'ArrowLeft') turn(at.value - 1)
}
// Turning the phone or resizing the window keeps the same page in view.
const steady = () => { const page = at.value; requestAnimationFrame(() => turn(page, false)) }
onMounted(() => { addEventListener('keydown', keys); addEventListener('resize', steady) })
onBeforeUnmount(() => { removeEventListener('keydown', keys); removeEventListener('resize', steady); reading.value = dirty.value = false })
watch(() => props.shown, on => { if (on && view.value) nextTick(() => turn(at.value, false)) })

// ---- Writing: the same pages, typed on directly ----
const fresh = ref('')
const saving = ref(false)
const problem = ref('')
const asking = ref(false)
const sure = ref(false)
let before = ''
const mark = () => JSON.stringify(draft.value ?? null)
watch(() => mark(), now => { dirty.value = !!draft.value && now !== before; problem.value = '' }, { flush: 'sync' })
const page = (p: StoryPage = { text: '' }): DraftPage => ({ ...p, text: p.text, more: p.more ?? '', key: crypto.randomUUID() })
function begin(story: Draft) {
  before = JSON.stringify(story)
  draft.value = story
  problem.value = ''
  asking.value = sure.value = false
  choosing.value = -1
}
function start() {
  const title = cleanTitle(fresh.value)
  begin({ id: crypto.randomUUID(), title, by: props.me ?? '', date: new Date().toISOString(), with: [], pages: [page()] })
  if (title) dirty.value = true
  at.value = 0
  nextTick(() => {
    turn(title ? 1 : 0, false)
    book.value?.querySelector<HTMLElement>(title ? '[data-name="story-page-0"]' : '[data-name="story-title"]')?.focus({ preventScroll: true })
  })
}
function edit() {
  const s = current.value?.story
  if (s) begin({ ...s, by: s.by ?? '', with: [...(s.with ?? [])], pages: s.pages.map(page) })
}
async function addPage() {
  const d = draft.value
  if (!d) return
  const i = Math.min(at.value, d.pages.length)
  d.pages.splice(i, 0, page())
  await nextTick()
  turn(i + 1, false)
  book.value?.querySelector<HTMLElement>(`[data-name="story-page-${i}"]`)?.focus({ preventScroll: true })
}
const others = computed(() => data.persons.filter(p => !people.value.some(q => q.id === p.id)).map(p => ({ id: p.id, label: option(p, data.persons) })).sort((a, b) => a.label.localeCompare(b.label)))
function addPerson(event: Event) {
  const el = event.target as HTMLSelectElement
  if (el.value) draft.value?.with.push(el.value)
  el.value = ''
}
async function keep(stories: Story[]) {
  saving.value = true
  problem.value = ''
  try { await data.savePerson({ ...owner.value, stories: stories.length ? stories : undefined }); return true } catch { problem.value = 'Couldn’t save. Check your connection and try again.'; return false } finally { saving.value = false }
}
async function save() {
  const d = draft.value
  if (!d) return
  const title = cleanTitle(d.title)
  if (!title) { turn(0); return void (problem.value = 'Finish the title first.') }
  const pages = d.pages.map(({ text, more, photo }): StoryPage => ({ text: text.trim(), ...(more.trim() ? { more: more.trim() } : {}), ...(photo ? { photo } : {}) })).filter(p => p.text || p.more || p.photo)
  if (!pages.length) { turn(1); return void (problem.value = 'Write at least one page.') }
  const story: Story = { id: d.id, title, date: d.date, pages, ...(d.by.trim() ? { by: d.by.trim() } : {}), ...(d.with.length ? { with: d.with } : {}), ...(d.photo ? { photo: d.photo } : {}), ...(d.quiet ? { quiet: true } : {}), ...(d.event ? { event: d.event } : {}) }
  const list = storiesOn(owner.value)
  if (!await keep(list.some(s => s.id === d.id) ? list.map(s => s.id === d.id ? story : s) : [...list, story])) return
  fresh.value = ''
  openId.value = d.id
  markRead(d.id)
  draft.value = undefined
  nextTick(() => turn(0, false))
}
async function remove() {
  if (!sure.value) return void (sure.value = true)
  if (await keep(storiesOn(owner.value).filter(s => s.id !== openId.value))) shut()
}
function cancel() {
  if (dirty.value && !asking.value) return void (asking.value = true)
  asking.value = false
  if (openId.value) { draft.value = undefined; nextTick(() => turn(0, false)) } else shut()
}

// Photos come from the files of the person the story is kept with; a new one is added there. 0 is the cover.
const choosing = ref(-1)
const theirs = ref<FileItem[]>([])
const thumbs = reactive<Record<string, string>>({})
const picker = ref<HTMLInputElement>()
async function choose(i: number) {
  if (choosing.value === i) return void (choosing.value = -1)
  choosing.value = i
  try {
    theirs.value = (await listFiles(owner.value.id)).filter(isImage).reverse()
    for (const item of theirs.value) contentUrl(owner.value.id, item.id).then(url => { thumbs[item.id] = url }).catch(() => {})
  } catch { theirs.value = [] }
}
function place(id: string | undefined, i = choosing.value) {
  const target = i === 0 ? draft.value : draft.value?.pages[i - 1]
  if (target) target.photo = id
  choosing.value = -1
}
async function upload() {
  const file = picker.value?.files?.[0], target = choosing.value === 0 ? draft.value : draft.value?.pages[choosing.value - 1]
  if (!file || !target) return
  saving.value = true
  problem.value = ''
  try {
    const item = await uploadFile(owner.value.id, await shrink(file, file.name, 1600))
    if (owner.value.id === props.person.id) emit('added', item)
    target.photo = item.id
    choosing.value = -1
  } catch (err) { problem.value = failure(err, 'Couldn’t add that photo.') } finally { saving.value = false; if (picker.value) picker.value.value = '' }
}

/** Steps back one thing. False means there was nothing here to step back from. */
function escape() {
  if (!view.value) return false
  if (asking.value) asking.value = false
  else if (choosing.value >= 0) choosing.value = -1
  else if (draft.value) cancel()
  else shut()
  return true
}
defineExpose({ open, escape })
</script>

<template>
  <div v-if="!view" class="st-shelf">
    <h2>{{ first(person) }}’s stories</h2>
    <p>{{ told.length ? told.length + (told.length === 1 ? ' story' : ' stories') + ' so far' : 'Nobody has told one yet' }}</p>
    <ul>
      <li v-for="{ story, owner: o } in told" :key="story.id">
        <button type="button" class="st-cover" :class="{ pictured: has(story.photo) }" @click="open(story.id)">
          <StoryPhoto v-if="has(story.photo)" :id="story.photo!" :owner="o.id" />
          <span><strong>{{ heading(story) }}</strong><small v-if="story.by">Told by {{ story.by }}</small></span>
        </button>
      </li>
      <li v-if="canEdit">
        <form class="st-cover blank" @submit.prevent="start">
          <label><strong>The story of</strong><textarea v-model="fresh" name="story-start" rows="3" placeholder="the time…" @keydown.enter.prevent="start" /></label>
          <button type="submit" class="pill accent">Start it</button>
        </form>
      </li>
    </ul>
  </div>

  <div v-else class="st-book" :class="{ writing: draft }">
    <div class="st-bar">
      <template v-if="draft">
        <button type="button" class="pill" :disabled="saving" @click="cancel">Cancel</button>
        <button type="button" class="pill dark" :disabled="saving" @click="save">{{ saving ? 'Saving…' : 'Save story' }}</button>
      </template>
      <template v-else>
        <button v-if="canEdit" type="button" class="circle" aria-label="Edit this story" title="Edit this story" @click="edit"><i class="mdi mdi-pencil-outline" /></button>
        <button type="button" class="circle" aria-label="Close this story" title="Close this story" @click="shut"><i class="mdi mdi-close" /></button>
      </template>
    </div>

    <div ref="book" class="st-pages" tabindex="-1" aria-label="Story pages" @scroll.passive="turned">
      <section class="st-page blue" :class="{ pictured: has(view.photo) }">
        <div class="st-words">
          <h2>The story of <Inline v-if="draft" v-model="draft.title" name="story-title" placeholder="the time…" label="Story title" /><template v-else>{{ view.title }}</template></h2>
          <p v-if="draft">Told by <Inline v-model="draft.by" name="story-by" placeholder="who?" label="Told by" /></p>
          <p v-else-if="view.by || moment">{{ [view.by && 'Told by ' + view.by, moment].filter(Boolean).join(' · ') }}</p>
          <button v-if="draft" type="button" class="pill" @click="choose(0)"><i class="mdi mdi-image-outline" /> {{ has(view.photo) ? 'Change photo' : 'Add a photo' }}</button>
        </div>
        <StoryPhoto v-if="has(view.photo)" :id="view.photo!" :owner="owner.id" />
      </section>

      <section v-for="(item, i) in view.pages" :key="draft ? draft.pages[i].key : i" class="st-page" :class="{ pictured: has(item.photo), flip: i % 2 }">
        <StoryPhoto v-if="has(item.photo)" :id="item.photo!" :owner="owner.id" />
        <div class="st-words">
          <template v-if="draft">
            <h2><Inline v-model="draft.pages[i].text" :name="'story-page-' + i" multiline :placeholder="i ? 'And then…' : 'It started when…'" label="What happened" /></h2>
            <p><Inline v-model="draft.pages[i].more" :name="'story-more-' + i" multiline placeholder="Add a detail" label="A detail" /></p>
            <div class="st-row">
              <button type="button" class="pill" @click="choose(i + 1)"><i class="mdi mdi-image-outline" /> {{ has(item.photo) ? 'Change photo' : 'Add a photo' }}</button>
              <button v-if="view.pages.length > 1" type="button" class="pill" @click="draft.pages.splice(i, 1)"><i class="mdi mdi-trash-can-outline" /> Remove page</button>
            </div>
          </template>
          <template v-else>
            <h2 v-if="item.text">{{ item.text }}</h2>
            <p v-if="item.more">{{ item.more }}</p>
          </template>
        </div>
      </section>

      <section class="st-page blue">
        <div class="st-words">
          <p>Who’s in this story</p>
          <div class="st-row">
            <template v-for="p in people" :key="p.id">
              <span v-if="draft" class="pill st-who"><Avatar :person="p" />{{ first(p) }}<button v-if="p.id !== owner.id" type="button" :aria-label="'Take out ' + name(p)" @click="draft.with = draft.with.filter(id => id !== p.id)"><i class="mdi mdi-close" /></button></span>
              <button v-else type="button" class="pill st-who" :disabled="p.id === person.id" @click="emit('open', p)"><Avatar :person="p" />{{ first(p) }}</button>
            </template>
            <label v-if="draft" class="pill st-add"><i class="mdi mdi-plus" /> Add someone<select name="story-with" aria-label="Add someone to this story" @change="addPerson"><option value="" /><option v-for="o in others" :key="o.id" :value="o.id">{{ o.label }}</option></select></label>
          </div>
          <template v-if="draft">
            <label class="st-when">Goes with<select v-model="draft.event" name="story-event"><option :value="undefined">Nothing on the timeline</option><option v-for="[key, label] in moments" :key="key" :value="key">{{ label }}</option><option v-if="draft.event && !moment" :value="draft.event">An event on someone else’s timeline</option></select></label>
            <label class="st-quiet"><input v-model="draft.quiet" type="checkbox" name="story-quiet" /> <span>Don’t offer this one at the top of Details<small>For anything private or sad. It stays in Stories.</small></span></label>
            <div v-if="openId" class="st-row"><button type="button" class="pill" :disabled="saving" @click="remove"><i class="mdi mdi-trash-can-outline" /> {{ sure ? 'Yes, delete this story' : 'Delete this story' }}</button></div>
          </template>
          <template v-else>
            <template v-if="next"><p class="st-next">Next about {{ first(person) }}</p><h2>{{ heading(next) }}</h2>
              <div class="st-row"><button type="button" class="pill" @click="open(next.id)">Read it <i class="mdi mdi-arrow-right" /></button></div></template>
            <div v-else class="st-row st-next"><button type="button" class="pill" @click="from = 'shelf'; shut()">{{ canEdit ? 'Tell another story' : 'Back to stories' }} <i class="mdi mdi-arrow-right" /></button></div>
          </template>
        </div>
      </section>
    </div>

    <div v-if="choosing >= 0" class="st-pick" role="dialog" aria-label="Choose a photo">
      <button type="button" class="pill" :disabled="saving" @click="picker?.click()"><i class="mdi mdi-tray-arrow-up" /> {{ saving ? 'Adding…' : 'Upload a photo' }}</button>
      <button v-if="choosing ? view.pages[choosing - 1]?.photo : view.photo" type="button" class="pill" @click="place(undefined)">No photo</button>
      <button type="button" class="circle" aria-label="Close" @click="choosing = -1"><i class="mdi mdi-close" /></button>
      <ul v-if="theirs.length"><li v-for="item in theirs" :key="item.id"><button type="button" :aria-label="'Use ' + item.filename" @click="place(item.id)"><img v-if="thumbs[item.id]" :src="thumbs[item.id]" alt="" /></button></li></ul>
    </div>
    <input ref="picker" class="files-input" type="file" tabindex="-1" aria-label="Upload a photo" :accept="ACCEPT.replace(',application/pdf', '')" @change="upload" />

    <div v-if="asking" class="pf-ask" role="alertdialog" aria-label="Unsaved story">
      <p>This story isn’t saved.</p>
      <button type="button" class="pill danger" @click="cancel">Discard</button>
      <button type="button" class="pill" @click="asking = false">Keep writing</button>
    </div>
    <p v-else-if="problem" class="pf-ask" role="alert">{{ problem }}</p>
    <nav class="st-nav" aria-label="Pages">
      <button type="button" class="circle" aria-label="Previous page" :disabled="!at" @click="turn(at - 1)"><i class="mdi mdi-arrow-left" /></button>
      <ol><li v-for="n in count" :key="n" :class="{ done: n - 1 <= at }"><button type="button" :aria-label="`Page ${n} of ${count}`" :aria-current="n - 1 === at ? 'page' : undefined" @click="turn(n - 1)" /></li></ol>
      <button v-if="draft" type="button" class="pill" @click="addPage"><i class="mdi mdi-plus" /> Page</button>
      <button type="button" class="circle" aria-label="Next page" :disabled="at >= count - 1" @click="turn(at + 1)"><i class="mdi mdi-arrow-right" /></button>
    </nav>
  </div>
</template>
