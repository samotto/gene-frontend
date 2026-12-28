<script setup lang="ts">
import DateInline from './DateInline.vue'
import { lifeDates } from './timeline'
import { parseDate } from './dateInput'
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import { useDataStore } from '../src/stores/data'
import type { Event, Person } from '../src/types/models'
import Files from './Files.vue'
import { ACCEPT, asPhoto, contentUrl, isImage, listFiles, shrink, uploadFile, failure, noteOn, type FileItem } from './files'
import Avatar from './Avatar.vue'
import Stories from './Stories.vue'
import StoryPhoto from './StoryPhoto.vue'
import EventFile from './EventFile.vue'
import { bornKey, diedKey, fileEvents, heading, missing, pickHook, storiesOn, toldAbout } from './stories'
import Inline from './Inline.vue'
import Pick from './Pick.vue'
import PlaceField from './PlaceField.vue'
import { hideNote, showNote } from './hover'
import { name, fullName, option, birthName } from './names'
import { findPlace, placeLabel } from './places'
import { SLOTS, otherSlot, type Edits, type Link, type Slot } from './edits'

/** `id` null means a new person is being created. */
const props = defineProps<{ id: string | null, focusId?: string, canEdit: boolean, startEditing?: boolean, tools: Edits, me?: string, closing?: boolean }>()
const emit = defineEmits<{ close: [], gone: [], open: [person: Person], center: [person: Person], created: [person: Person],
  add: [link: { kind: Link, anchor: Person, x: number, y: number }] }>()
const data = useDataStore()
const person = computed(() => data.persons.find(p => p.id === props.id))
const find = (id?: string) => data.persons.find(p => p.id === id)
const born = computed(() => person.value ? birthName(person.value, data.persons) : null)

// ---- Reading ----
const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
function pretty(date?: string) {
  const [, y, m, d] = date?.match(/^(\d{4})(?:-(\d{2}))?(?:-(\d{2}))?/) ?? []
  return !y ? '' : [d && +d, m && months[+m - 1], y].filter(Boolean).join(' ')
}
const show = (date?: string) => pretty(date) || date || ''
/** What to store for a date field. One that wasn't touched keeps exactly what was recorded. */
const stored = (text: string, original?: string) => text === show(original) ? original ?? '' : parseDate(text)
const year = (date?: string) => date?.match(/^\d{4}/)?.[0] ?? ''
function ageAt(dob?: string, at?: string) {
  if (!year(dob)) return null
  const end = at || new Date().toISOString().slice(0, 10)
  if (!year(end)) return null
  const whole = dob!.length >= 10 && end.length >= 10
  return +year(end) - +year(dob) - (whole && end.slice(5) < dob!.slice(5) ? 1 : 0)
}
const life = computed(() => {
  const p = person.value && lifeDates([person.value], mine.value).get(person.value.id)
  if (!p) return { dates: '' }
  const age = ageAt(p.dob, p.dod)
  if (p.dod) return { dates: [pretty(p.dob) || '?', pretty(p.dod)].join(' – '), after: age != null ? ' · aged ' + age : '' }
  return p.dob ? { before: 'Born ', dates: pretty(p.dob), after: age != null && age < 110 ? ' · age ' + age : '' } : { before: 'No dates recorded', dates: '' }
})

interface Kin { who: Person, detail: string, kind?: 'marriage' | 'parent' | 'child', wed?: Draft, split?: Draft, adopted?: Draft, slot?: Slot, canSwap?: boolean }
const family = computed(() => {
  const p = person.value
  if (!p) return []
  // While editing this reads the unsaved copies, so the list always matches the timeline beside it.
  const all: Draft[] = editing.value ? drafts.value : mine.value.map(copyOf)
  const when = (d?: Draft) => { const y = d && year(stored(d.when, d.at) ?? ''); return y ? ' ' + y : '' }
  const own = slotsOf(p)
  const parents = SLOTS.map(slot => ({ slot, who: find(own[slot]) })).filter((x): x is { slot: Slot, who: Person } => !!x.who)
  const between = (type: string, who: Person) => all.find(d => d.e.type === type && partner(d.e)?.id === who.id)
  const adoption = (parent: Person, child: Person) => all.find(d => d.e.type === 'Adopted By' && d.e.pId === child.id && d.e.oId === parent.id)
  const partners = [...new Set(all.filter(d => d.e.type === 'Marriage').map(d => partner(d.e)).filter((x): x is Person => !!x))]
  const children = data.persons.map(who => ({ who, slots: slotsOf(who) })).filter(({ slots }) => slots.dadId === p.id || slots.momId === p.id)
  const siblings = parents.length ? data.persons.filter(q => q.id !== p.id && parents.some(({ slot, who }) => q[slot] === who.id)) : []
  const rows = {
    parents: parents.map(({ slot, who }): Kin => {
      const adopted = adoption(who, p)
      return { who, kind: 'parent', slot, adopted, canSwap: !find(own[otherSlot(slot)]), detail: roles[slot] + (adopted ? ' · adopted' + when(adopted) : '') }
    }),
    partners: partners.map((who): Kin => {
      const wed = between('Marriage', who), split = between('Divorce', who)
      return { who, kind: 'marriage', wed, split, detail: 'Married' + when(wed) + (split ? ' · divorced' + when(split) : '') }
    }),
    siblings: siblings.map((who): Kin => ({ who, detail: parents.every(({ slot, who: parent }) => who[slot] === parent.id) ? '' : 'Half-sibling' })),
    children: children.map(({ who, slots }): Kin => {
      const slot: Slot = slots.dadId === p.id ? 'dadId' : 'momId', adopted = adoption(p, who)
      return { who, kind: 'child', slot, adopted, canSwap: !find(slots[otherSlot(slot)]), detail: [year(who.dob) && 'b. ' + year(who.dob), adopted && 'adopted' + when(adopted)].filter(Boolean).join(' · ') }
    }),
  }
  return [
    { title: 'Parents', kind: 'parent' as Link, full: parents.length > 1, rows: rows.parents },
    { title: 'Partners', kind: 'spouse' as Link, full: false, rows: rows.partners },
    { title: 'Siblings', kind: 'sibling' as Link, full: false, rows: rows.siblings },
    { title: 'Children', kind: 'child' as Link, full: false, rows: rows.children },
  ]
})
// While editing, empty groups come last so someone can be added to them without moving the others.
const groups = computed(() => [...family.value.filter(group => group.rows.length), ...(editing.value ? family.value.filter(group => !group.rows.length) : [])])

const icons: Record<string, string> = { Birth: 'mdi-baby-face-outline', Death: 'mdi-flower-outline', Marriage: 'mdi-heart', Divorce: 'mdi-heart-broken',
  'Adopted By': 'mdi-home-heart', Baptism: 'mdi-water-outline', Confirmation: 'mdi-water-outline', Move: 'mdi-map-marker-path', Enlist: 'mdi-shield-outline',
  Graduation: 'mdi-school-outline', Employment: 'mdi-briefcase-outline', Retirement: 'mdi-briefcase-outline', Citizenship: 'mdi-passport', Funeral: 'mdi-candle' }
const verbs: Record<string, string> = { Marriage: 'Married', Divorce: 'Divorced from' }
const linking = (e: Event) => ['Marriage', 'Divorce', 'Adopted By'].includes(e.type ?? '')
const verb = (e: Event) => e.type === 'Adopted By' ? (e.pId === props.id ? 'Adopted by' : 'Adopted') : verbs[e.type ?? ''] ?? (e.type || e.category || 'Event')
const partner = (e: Event) => find(e.pId === props.id ? e.oId : e.pId)
function headline(e: Event) {
  const other = partner(e), who = other ? name(other) : ''
  return linking(e) ? verb(e) + ' ' + who : verb(e) + (who ? ' · with ' + who : '')
}
const place = (e: Event) => placeLabel(data.locations.find(l => l.id === e.locId))
const mine = computed(() => data.events.filter(e => e.pId === props.id || e.oId === props.id))
/** An event being edited. `at` is its recorded date; `when` and `place` are the words typed; `spot` holds its row still while it is open. */
interface Draft { id: string, base: string, at: string, spot: string, e: Event, when: string, place: string }
interface Moment { key: string, links: string[], date: string, sort: string, icon: string, title: string, where: string, note: string, draft?: Draft }
const icon = (e: Event) => icons[e.type ?? ''] ?? 'mdi-calendar-blank-outline'
// A birth or death event also answers to the name its plain date had before the event was added.
const linkKeys = (e: Event) => [e.id, ...(e.type === 'Birth' && e.pId ? [bornKey(e.pId)] : []), ...(e.type === 'Death' && e.pId ? [diedKey(e.pId)] : [])]
const timeline = computed<Moment[]>(() => {
  const p = person.value
  if (!p) return []
  // Drafts keep their place in the list while a date is being typed.
  const items: Moment[] = editing.value
    ? drafts.value.map(d => { const date = stored(d.when, d.at) ?? ''; return { key: d.id, links: linkKeys(d.e), date, sort: active.value === d.id ? d.spot : date, icon: icon(d.e), title: headline(d.e), where: d.place, note: d.e.note ?? '', draft: d } })
    : mine.value.map(e => ({ key: e.id, links: linkKeys(e), date: e.date ?? '', sort: e.date ?? '', icon: icon(e), title: headline(e), where: place(e), note: e.note ?? '' }))
  const has = (type: string) => (editing.value ? drafts.value.map(d => d.e) : mine.value).some(e => e.type === type && e.pId === p.id)
  const [dob, dod] = editing.value ? [stored(form.dob, p.dob), stored(form.dod, p.dod)] : [p.dob, p.dod]
  if (dob && !has('Birth')) items.push({ key: 'born', links: [bornKey(p.id)], date: dob, sort: dob, icon: icons.Birth, title: 'Born', where: '', note: '' })
  if (dod && !has('Death')) items.push({ key: 'died', links: [diedKey(p.id)], date: dod, sort: dod, icon: icons.Death, title: 'Died', where: '', note: '' })
  return items.sort((a, b) => (a.sort || '9999').localeCompare(b.sort || '9999'))
})

// ---- The folder: tabs and memories ----
const tabs = ['Details', 'Stories', 'Files'] as const
const tab = ref<typeof tabs[number]>('Details')
// Family sits beside the page on a wide screen and inside Details on a narrow one.
const wideQuery = matchMedia('(min-width: 741px)')
const wide = ref(wideQuery.matches)
const onWide = () => { wide.value = wideQuery.matches }
wideQuery.addEventListener('change', onWide)
onBeforeUnmount(() => wideQuery.removeEventListener('change', onWide))

const first = (p: Person) => p.first_name || p.nickname || name(p)
// Present tense only when there is a birth year, no death, and they could still be alive.
const living = computed(() => { const p = person.value; return !!p && !p.dod && !!year(p.dob) && new Date().getFullYear() - +year(p.dob) < 110 })

// ---- What goes with each event: stories, and files of anyone the event belongs to ----
const moments = computed(() => timeline.value.map((m): [string, string] => [m.links[0], [year(m.date), m.title].filter(Boolean).join(' · ')]))
const draftFiles = ref<Record<string, string>>({})
const draftStories = ref<Record<string, string>>({})
const fileLinks = computed(() => editing.value ? draftFiles.value : person.value ? fileEvents(person.value) : {})
const storyEvent = (t: { story: { id: string, event?: string } }) => (editing.value ? draftStories.value[t.story.id] : undefined) ?? t.story.event ?? ''
const ownFiles = computed(() => files.value?.items ?? [])
const theirFiles = reactive<Record<string, FileItem[]>>({})
const relatedFiles = computed(() => {
  const keys = new Set(timeline.value.flatMap(m => m.links))
  return data.persons.filter(p => p.id !== props.id && p.file_events).flatMap(p => Object.entries(fileEvents(p)).filter(([, key]) => keys.has(key)).map(([id, key]) => ({ owner: p.id, id, key })))
})
const attached = computed(() => new Map(timeline.value.map(m => [m.key, {
  stories: told.value.filter(t => m.links.includes(storyEvent(t))),
  files: [
    ...ownFiles.value.filter(f => m.links.includes(fileLinks.value[f.id])).map(item => ({ item, owner: props.id!, theirs: false })),
    ...relatedFiles.value.filter(f => m.links.includes(f.key)).flatMap(f => { const item = theirFiles[f.owner]?.find(x => x.id === f.id); return item ? [{ item, owner: f.owner, theirs: true }] : [] }),
  ],
}])))
const attachOptions = (m: Moment): [string, string][] => [['', 'Choose a story or file'],
  ...told.value.filter(t => !m.links.includes(storyEvent(t))).map(t => ['s:' + t.story.id, heading(t.story)] as [string, string]),
  ...ownFiles.value.filter(f => !m.links.includes(fileLinks.value[f.id])).map(f => ['f:' + f.id, f.filename] as [string, string])]
/** Attaches while editing. An empty `key` takes it off the timeline. */
function attach(what: string, key: string) {
  const id = what.slice(2)
  if (what.startsWith('s:')) draftStories.value[id] = key
  else if (what && key) draftFiles.value[id] = key
  else if (what) delete draftFiles.value[id]
}
async function linkFile(id: string, key: string) {
  if (editing.value) return void attach('f:' + id, key)
  const p = person.value
  if (!p) return
  const links = fileEvents(p)
  if (key) links[id] = key; else delete links[id]
  await attempt(() => data.savePerson({ ...p, file_events: Object.keys(links).length ? links : undefined }))
}

// ---- Stories: Details offers one at a time, and a different one each visit ----
const stories = ref<InstanceType<typeof Stories>>()
const reading = ref(false)
const storyDirty = ref(false)
const told = computed(() => props.id ? toldAbout(props.id, data.persons) : [])
const hookId = ref('')
const hook = computed(() => told.value.find(t => t.story.id === hookId.value && !t.story.quiet))
const another = () => { hookId.value = props.id ? pickHook(props.id, told.value) : '' }
watch([() => props.id, tab], ([, now]) => { if (now === 'Details') another() }, { immediate: true })
watch(told, () => { if (!hook.value) another() })
async function readStory(id: string) {
  tab.value = 'Stories'
  await nextTick()
  stories.value?.open(id, 'details')
}

// Memories are kept on the person as an extra field. A save sends the whole person, so nothing else is lost.
interface Memory { text: string, by?: string, date?: string }
const NEWEST = 2
const memories = computed<Memory[]>(() => {
  const kept = person.value?.memories
  return Array.isArray(kept) ? kept.filter((m): m is Memory => !!m && typeof m === 'object' && typeof (m as Memory).text === 'string') : []
})
const question = computed(() => {
  const p = person.value
  if (!p) return ''
  return (living.value || year(p.dod) >= '1950' ? 'What do you remember about ' : 'What has been passed down about ') + first(p) + '?'
})
const writing = ref(false)
const memory = ref('')
async function saveMemories(list: Memory[]) {
  const p = person.value
  if (!p) return false
  return attempt(() => data.savePerson({ ...p, memories: list.length ? list : undefined }))
}
async function addMemory() {
  const text = memory.value.trim()
  if (!text) return void (writing.value = false)
  if (await saveMemories([...memories.value, freshMemory(text)])) { memory.value = ''; writing.value = false }
}
// Newest first. Only a couple show until "See all" is pressed, so the page fits on one screen.
const allMemories = ref(false)
const wholeNote = ref(false)
const shown = computed(() => {
  const list = (editing.value ? draftMemories.value : memories.value).map((item, index) => ({ item, index })).reverse()
  return allMemories.value ? list : list.slice(0, NEWEST)
})
const total = computed(() => editing.value ? draftMemories.value.length : memories.value.length)
watch(() => props.id, () => { tab.value = 'Details'; writing.value = false; memory.value = ''; leaving.value = ''; allMemories.value = wholeNote.value = false })

// ---- Editing: the same page, where the words themselves can be typed over ----
const editing = ref(false)
const saving = ref(false)
const problem = ref('')
const sure = ref(false)
const form = reactive({ first_name: '', middle_name: '', last_name: '', maiden_name: '', nickname: '', dob: '', dod: '', pic: '', note: '' })
const fields = Object.keys(form) as (keyof typeof form)[]
const draftMemories = ref<Memory[]>([])
const page = ref<HTMLElement>()
const scrolled = ref(false)
// The name slides in when the page moves on to someone else, but not when editing ends.
const arrived = ref(false)
watch(() => props.id, () => {
  arrived.value = true
  scrolled.value = false
  const root = page.value
  if (!root) return
  root.scrollTop = 0
  root.closest('.pf-in')?.querySelectorAll<HTMLElement>('.pf-rail, .pf-side, .timeline, .pf-files').forEach(el => { el.scrollTop = 0 })
}, { flush: 'post' })
let filled = ''
const before = ref('')
const snapshot = () => JSON.stringify([form, draftMemories.value, draftFiles.value, draftStories.value])
const personChanged = computed(() => editing.value && snapshot() !== before.value)
const unsaved = computed(() => personChanged.value || eventsChanged.value || moves.value.length > 0 || (writing.value && !!memory.value.trim()) || storyDirty.value)

// Events are edited as copies and saved together with everything else.
const drafts = ref<Draft[]>([])
const gone = ref<string[]>([])
const active = ref('')
const mark = (d: Draft) => JSON.stringify([d.e, d.when, d.place])
function copyOf(e: Event): Draft {
  const d = { id: e.id, base: '', at: e.date ?? '', spot: e.date ?? '', e: { ...e }, when: show(e.date), place: place(e) }
  return { ...d, base: mark(d) }
}
const touched = (d: Draft) => mark(d) !== d.base
const eventsChanged = computed(() => editing.value && (gone.value.length > 0 || drafts.value.some(touched)))
// A relationship changed from the family list saves straight away, so copies nobody has touched follow it.
watch(mine, list => {
  if (!editing.value) return
  const known = new Map(drafts.value.map(d => [d.id, d]))
  drafts.value = [
    ...list.filter(e => !gone.value.includes(e.id)).map(e => { const d = known.get(e.id); return d && touched(d) ? d : copyOf(e) }),
    ...drafts.value.filter(d => !list.some(e => e.id === d.id) && touched(d)),
  ]
})
// A complaint about what was typed goes away as soon as it is changed.
watch(() => JSON.stringify([form, drafts.value.map(mark)]), () => { problem.value = '' })
function addEvent() {
  const d = copyOf({ id: crypto.randomUUID(), type: '', date: '', pId: props.id!, oId: '', locId: '', note: '' })
  drafts.value.push(d)
  openMoment(d.id, 'type')
}
/** Opens one row for typing, starting with the part that was clicked. */
function openMoment(key: string, part?: string) {
  if (key === 'born' || key === 'died') return void focusField(key === 'born' ? 'dob' : 'dod')
  // A new row that was left empty goes away again.
  drafts.value = drafts.value.filter(d => d.id === key || touched(d) || mine.value.some(e => e.id === d.id))
  const opened = drafts.value.find(d => d.id === key)
  if (opened) opened.spot = stored(opened.when, opened.at) ?? ''
  active.value = key
  nextTick(() => {
    const row = page.value?.querySelector('.moment.open')
    row?.scrollIntoView({ block: 'nearest' })
    row?.querySelector<HTMLElement>(`[data-name="event-${part ?? 'date'}"], [name="event-${part ?? 'date'}"]`)?.focus()
  })
}
const partOf = (event: MouseEvent) => (event.target as HTMLElement).closest<HTMLElement>('[data-part]')?.dataset.part
function dropEvent(d: Draft) {
  if (mine.value.some(e => e.id === d.id)) gone.value.push(d.id)
  drafts.value = drafts.value.filter(x => x.id !== d.id)
  active.value = ''
}

// Relatives are edited in their own rows. Dates there are the same copies the timeline uses;
// who is whose father or mother waits here until Save.
const roles = { dadId: 'Father', momId: 'Mother' }
const moves = ref<{ child: string, parent: string, slot: Slot | '' }[]>([])
const activeKin = ref('')
/** A child's two parents, with any change that hasn't been saved yet. */
function slotsOf(child: Person) {
  const now = { dadId: child.dadId ?? '', momId: child.momId ?? '' }
  for (const move of moves.value) {
    if (move.child !== child.id) continue
    for (const slot of SLOTS) if (now[slot] === move.parent) now[slot] = ''
    if (move.slot) now[move.slot] = move.parent
  }
  return now
}
function setSlot(row: Kin, slot: Slot | '') {
  const [child, parent] = row.kind === 'child' ? [row.who, person.value!] : [person.value!, row.who]
  moves.value = moves.value.filter(m => m.child !== child.id || m.parent !== parent.id)
  if (!slot || child[slot] !== parent.id) moves.value.push({ child: child.id, parent: parent.id, slot })
}
const fresh = (fields: Pick<Event, 'type' | 'pId' | 'oId'>) => { drafts.value.push({ ...copyOf({ id: crypto.randomUUID(), date: '', locId: '', note: '', ...fields }), base: '' }) }
function setSplit(row: Kin, on: boolean) {
  if (row.split && !on) dropEvent(row.split)
  else if (!row.split && on && row.wed) { fresh({ type: 'Divorce', pId: row.wed.e.pId, oId: row.wed.e.oId }); focusField('split-date') }
}
function setAdopted(row: Kin, on: boolean) {
  const [child, parent] = row.kind === 'child' ? [row.who.id, props.id!] : [props.id!, row.who.id]
  if (row.adopted && !on) dropEvent(row.adopted)
  else if (!row.adopted && on) { fresh({ type: 'Adopted By', pId: child, oId: parent }); focusField('adopted-date') }
}
/** Takes the relationship apart. The person stays, and nothing is saved until Save. */
function unlink(row: Kin) {
  for (const d of [row.split, row.wed, row.adopted]) if (d) dropEvent(d)
  if (row.kind !== 'marriage') setSlot(row, '')
  activeKin.value = ''
}
function setPartner(e: Event, id: string) {
  if (e.pId === props.id) e.oId = id
  else if (id) e.pId = id
  else { e.pId = props.id!; e.oId = '' }
}
function begin() {
  for (const key of fields) form[key] = (person.value?.[key] as string | undefined) ?? ''
  form.dob = show(form.dob)
  form.dod = show(form.dod)
  drafts.value = mine.value.map(copyOf)
  gone.value = []
  moves.value = []
  active.value = activeKin.value = ''
  draftMemories.value = memories.value.map(m => ({ ...m }))
  draftFiles.value = person.value ? fileEvents(person.value) : {}
  draftStories.value = {}
  // A birth name worked out from their parents is shown on the page, so it can be corrected here too.
  filled = ''
  const p = person.value
  if (!form.maiden_name && born.value) form.maiden_name = filled = born.value.surname
  before.value = snapshot()
  problem.value = ''
  leaving.value = ''
  sure.value = false
  // A memory being typed carries over into the fields rather than vanishing.
  if (writing.value && memory.value.trim()) draftMemories.value.push(freshMemory(memory.value.trim()))
  writing.value = false
  memory.value = ''
  tab.value = 'Details'
  editing.value = true
  arrived.value = false
  if (!p) focusField('first_name')
}
const focusField = (field: string) => nextTick(() => document.querySelector<HTMLElement>(`.pf [data-name="${field}"]`)?.focus())
/** Enter saves from a one-line field; in notes and memories it starts a new line. */
function enter(event: KeyboardEvent) {
  const el = event.target as HTMLElement
  if (!el.matches('.ed[contenteditable]') || el.ariaMultiLine === 'true' || event.isComposing) return
  event.preventDefault()
  save()
}
const freshMemory = (text: string): Memory => ({ text, date: new Date().toISOString().slice(0, 10), ...(props.me ? { by: props.me } : {}) })
function draftMemory() {
  draftMemories.value.push(freshMemory(''))
  focusField('memory-' + (draftMemories.value.length - 1))
}
function finish() { editing.value = false; moves.value = []; active.value = activeKin.value = ''; choosing.value = false; leaving.value = ''; problem.value = '' }

// Leaving with something unsaved asks first. `leaving` holds where to go once they decide.
const leaving = ref<'' | 'reading' | 'close'>('')
const keep = ref<HTMLButtonElement>()
function leave(to: 'reading' | 'close') {
  if (saving.value) return
  if (unsaved.value) { leaving.value = to; return void nextTick(() => keep.value?.focus()) }
  if (to === 'close' || !props.id) emit('close')
  else finish()
}
// The tree is hidden behind an open person, so showing them on it means closing the folder too.
function showOnTree() {
  if (!unsaved.value && person.value) emit('center', person.value)
  leave('close')
}
function discard() {
  const to = leaving.value
  writing.value = false
  memory.value = ''
  if (to === 'close' || !props.id) emit('close')
  else finish()
}
/** Escape steps back one thing at a time: a question, a menu, editing, then the folder. */
function escape() {
  if (leaving.value) leaving.value = ''
  else if (tab.value === 'Stories' && stories.value?.escape()) return
  else if (document.querySelector('.place-list')) (document.activeElement as HTMLElement | null)?.blur()
  else if (choosing.value) choosing.value = false
  else if (writing.value && !memory.value.trim()) writing.value = false
  else leave(editing.value || writing.value ? 'reading' : 'close')
}
defineExpose({ escape, leave })
const okDate = (text: string, original?: string) => stored(text, original) !== null
const DATES = 'Check the date or choose between the two interpretations.'
async function attempt(action: () => Promise<unknown>) {
  saving.value = true
  problem.value = ''
  try { await action(); return true } catch { problem.value = 'Couldn’t save. Check your connection and try again.'; return false } finally { saving.value = false }
}
async function save() {
  const dob = stored(form.dob, person.value?.dob), dod = stored(form.dod, person.value?.dod)
  if (dob === null || dod === null) return void (problem.value = DATES)
  if (dob && dod && dob.slice(0, Math.min(dob.length, dod.length)) > dod.slice(0, Math.min(dob.length, dod.length))) return void (problem.value = 'Death cannot be before birth.')
  if (!form.first_name.trim() && !form.last_name.trim() && !form.nickname.trim()) return void (problem.value = 'Add at least a name.')
  const changes = drafts.value.filter(touched)
  const unclear = changes.find(d => !d.e.type || !okDate(d.when, d.at))
  if (unclear) { openMoment(unclear.id, unclear.e.type ? 'date' : 'type'); return void (problem.value = unclear.e.type ? DATES : 'Choose what happened for the new event.') }
  const several = changes.find(d => d.place !== place(d.e) && findPlace(d.place, data.locations).length > 1)
  if (several) { openMoment(several.id, 'place'); return void (problem.value = `More than one place is called “${several.place.trim()}”. Pick one from the list.`) }
  if (form.pic.trim() && form.pic !== (person.value?.pic ?? '') && !/^https:\/\/|^data:image\//i.test(form.pic.trim())) return void (problem.value = 'A photo link needs to start with https://.')
  if (!await attempt(async () => {
    for (const d of changes) {
      const event = { ...d.e, date: stored(d.when, d.at) ?? '' }
      // Words that match a place already recorded use that one. Anything else becomes a new place.
      let made = ''
      if (d.place !== place(d.e)) {
        const known = findPlace(d.place, data.locations)[0]
        event.locId = !d.place.trim() ? '' : known?.id ?? (made = crypto.randomUUID())
        if (made) await data.saveLocation({ id: made, name: d.place.trim().replace(/\s+/g, ' ') })
      }
      // A place made for an event that then doesn't save is taken away again.
      try { await data.saveEvent(event) } catch (err) { if (made) await data.deleteLocation(made).catch(() => {}); throw err }
      drafts.value = drafts.value.map(x => x.id === d.id ? copyOf(event) : x)
    }
    for (const id of [...gone.value]) { await data.deleteEvent(id); gone.value = gone.value.filter(x => x !== id) }
  })) return
  // A child's parents are kept on the child, so those changes save to that person.
  const kids = [...new Set(moves.value.map(m => m.child))].filter(id => id !== props.id)
  if (!await attempt(async () => {
    for (const id of kids) {
      const child = find(id)
      if (child) await data.savePerson({ ...child, ...slotsOf(child) })
      moves.value = moves.value.filter(m => m.child !== id)
    }
  })) return
  // A story kept with someone else saves to them; this person's own go with the save below.
  const moved = told.value.filter(t => t.owner.id !== props.id && draftStories.value[t.story.id] !== undefined)
  if (!await attempt(async () => {
    for (const { owner, story } of moved) {
      const p = find(owner.id)
      if (p) await data.savePerson({ ...p, stories: storiesOn(p).map(s => s.id === story.id ? { ...s, event: draftStories.value[s.id] || undefined } : s) })
    }
  })) return
  if (props.id && !personChanged.value && !moves.value.length) return finish()
  const typed = Object.fromEntries(fields.map(key => [key, form[key].trim()])) as typeof form
  const next: Person = { ...(person.value ?? { id: crypto.randomUUID() }), ...typed, dob, dod, ...(person.value && moves.value.length ? slotsOf(person.value) : {}) }
  const kept = draftMemories.value.filter(m => m.text.trim()).map(m => ({ ...m, text: m.text.trim() }))
  if (kept.length || next.memories) next.memories = kept.length ? kept : undefined
  if (Object.keys(draftFiles.value).length || next.file_events) next.file_events = Object.keys(draftFiles.value).length ? { ...draftFiles.value } : undefined
  if (person.value && storiesOn(person.value).length) next.stories = storiesOn(person.value).map(s => draftStories.value[s.id] === undefined ? s : { ...s, event: draftStories.value[s.id] || undefined })
  // An untouched autofill, or one that matches the last name, isn't written to the record.
  const maiden = form.maiden_name.trim()
  if (!maiden || maiden === filled || maiden.toLowerCase() === form.last_name.trim().toLowerCase()) { if (!person.value?.maiden_name || !maiden) next.maiden_name = undefined }
  if (!await attempt(() => data.savePerson(next))) return
  if (!props.id) emit('created', next)
  else finish()
}
// Profile photo: a small copy goes into the person's files, and the record points at it.
const files = ref<InstanceType<typeof Files>>()
const photoPicker = ref<HTMLInputElement>()
async function setPhoto(id: string) {
  const p = person.value
  if (!p) return
  await attempt(() => data.savePerson({ ...p, photo_id: id || undefined }))
}
// Details shows only the newest few; the Files tab has them all.
const few = computed(() => { const list = [...ownFiles.value].reverse(); return { photos: list.filter(isImage).slice(0, 4), papers: list.filter(f => !isImage(f)).slice(0, 2) } })
// The camera button offers a new upload or any picture already in their files.
const choosing = ref(false)
const theirs = ref<FileItem[]>([])
const thumbs = reactive<Record<string, string>>({})
async function choosePhoto() {
  choosing.value = !choosing.value
  const p = person.value
  if (!choosing.value || !p) return
  try {
    theirs.value = (await listFiles(p.id)).filter(isImage).reverse()
    for (const item of theirs.value) contentUrl(p.id, item.id).then(url => { thumbs[item.id] = url }).catch(() => {})
  } catch { theirs.value = [] }
}
watch(() => props.id, () => { choosing.value = false; theirs.value = [] })
async function usePhoto(item: FileItem) {
  const p = person.value
  if (!p) return
  choosing.value = false
  saving.value = true
  problem.value = ''
  try {
    const { id, copy } = await asPhoto(p.id, item)
    if (copy) files.value?.added(copy)
    await setPhoto(id)
  } catch (err) { problem.value = failure(err, 'Couldn’t set that photo.') } finally { saving.value = false }
}
async function pickPhoto() {
  const file = photoPicker.value?.files?.[0], p = person.value
  if (!file || !p) return
  saving.value = true
  problem.value = ''
  try {
    const item = await uploadFile(p.id, await shrink(file, file.name), '', 'Profile photo')
    files.value?.added(item)
    await setPhoto(item.id)
  } catch (err) { problem.value = failure(err, 'Couldn’t add that photo.') } finally { saving.value = false; if (photoPicker.value) photoPicker.value.value = '' }
}
async function remove() {
  const p = person.value
  if (p && await attempt(() => data.deletePerson(p.id))) emit('gone')
}
function cancel() { if (props.id) finish(); else emit('close') }

const types = ['Adopted By', 'Baptism', 'Birth', 'Citizenship', 'Confirmation', 'Death', 'Marriage', 'Divorce', 'Employment', 'Enlist', 'Funeral', 'Graduation', 'Move', 'Retirement']
const others = computed(() => [...data.persons].filter(p => p.id !== props.id).sort((a, b) => name(a).localeCompare(name(b))))
const typeOptions = (e: Event): [string, string][] => [...(e.type ? [] : [['', 'What happened?'] as [string, string]]), ...[...new Set([...types, ...(e.type ? [e.type] : [])])].map(t => [t, t] as [string, string])]
const whoOptions = computed<[string, string][]>(() => [['', 'Nobody else'], ...others.value.map(p => [p.id, option(p, data.persons)] as [string, string])])
const age = computed(() => {
  const dob = stored(form.dob, person.value?.dob) ?? '', dod = stored(form.dod, person.value?.dod) ?? ''
  const n = ageAt(dob, dod)
  return n == null || (!dod && n >= 110) ? '' : dod ? ' · aged ' + n : ' · age ' + n
})
function openKin(row: Kin) {
  if (!editing.value) return void emit('open', row.who)
  activeKin.value = row.who.id
  nextTick(() => {
    const el = document.querySelector('.kin-main.open')
    el?.scrollIntoView({ block: 'nearest' })
    el?.querySelector<HTMLElement>('.ed[contenteditable], select')?.focus()
  })
}

// ---- Fitting on one screen ----
// A large family switches to tighter rows, and long text gets a "See all", only when it really doesn't fit.
const dense = ref(false)
const clippedNote = ref(false)
const clippedMemory = ref(false)
const clipped = (el: Element) => el.scrollHeight > el.clientHeight + 1
async function fit() {
  // Editing keeps the rows as they were, so nothing jumps.
  if (!editing.value) dense.value = false
  await nextTick()
  const root = page.value
  if (!root) return
  const rail = document.getElementById('pf-rail')
  if (!editing.value) dense.value = wide.value && !!rail && clipped(rail)
  if (editing.value) return
  if (!wholeNote.value) clippedNote.value = [...root.querySelectorAll('.note')].some(clipped)
  if (!allMemories.value) clippedMemory.value = [...root.querySelectorAll('blockquote')].some(clipped)
}
watch([() => props.id, groups, shown, editing, wide, () => person.value?.note, wholeNote], fit, { flush: 'post' })
onMounted(() => { fit(); addEventListener('resize', fit) })
onBeforeUnmount(() => removeEventListener('resize', fit))
watch(() => [props.id, props.startEditing], () => { editing.value = false; if (!props.id || props.startEditing) begin() }, { immediate: true })
watch(relatedFiles, list => {
  for (const owner of new Set(list.map(f => f.owner))) if (!theirFiles[owner]) listFiles(owner).then(items => { theirFiles[owner] = items }).catch(() => {})
}, { immediate: true })
</script>

<template>
  <!-- The person's tabs sit in the toolbar, right beside the Gene tab. -->
  <Teleport defer to="#folder-tabs">
    <div class="pf-tabs" role="group" aria-label="Sections">
      <template v-if="person">
        <button v-for="item in tabs" :key="item" type="button" :class="{ on: tab === item }" :aria-pressed="tab === item" @click="tab = item">{{ item }}<svg viewBox="0 0 65.95 53.76" preserveAspectRatio="none" aria-hidden="true"><path d="M0 0C34.4 0 40 38.4 65.95 53.76H0Z" /></svg></button>
      </template>
      <span v-else class="on">New person<svg viewBox="0 0 65.95 53.76" preserveAspectRatio="none" aria-hidden="true"><path d="M0 0C34.4 0 40 38.4 65.95 53.76H0Z" /></svg></span>
    </div>
  </Teleport>
  <section class="pf" :class="{ dense, editing, closing, fresh: !person, solo: tab === 'Stories' }" :aria-label="person ? name(person) : 'New person'">
    <div class="pf-in">
      <aside class="drawer">
        <header v-show="!(tab === 'Stories' && reading)" class="pf-bar">
          <p>{{ !person ? 'New person' : scrolled || tab !== 'Details' ? name(person) : editing ? 'Editing' : '' }}</p>
          <template v-if="editing">
            <button type="button" class="pill" :disabled="saving" @click="cancel">Cancel</button>
            <button type="button" class="pill accent" :disabled="saving" @click="save">{{ saving ? 'Saving…' : person ? 'Save' : 'Add person' }}</button>
          </template>
          <template v-else-if="person && tab === 'Details'">
            <button v-if="person.id !== focusId" type="button" class="circle" aria-label="Show on tree" title="Show on tree" @click="showOnTree"><i class="mdi mdi-crosshairs-gps" /></button>
            <button v-if="canEdit" type="button" class="pill" @click="begin"><i class="mdi mdi-pencil-outline" />Edit</button>
          </template>
          <button type="button" class="circle close" aria-label="Close" title="Close" @click="leave('close')"><i class="mdi mdi-close" /></button>
        </header>

        <div v-show="tab === 'Details'" ref="page" class="pf-page" @scroll.passive="scrolled = page!.scrollTop > 90" @keydown.enter="enter">
          <div class="hero">
            <div class="portrait">
              <button v-if="!editing && person?.photo_id" type="button" class="pf-photo" aria-label="Open this photo" @click="files?.open(String(person.photo_id))"><Avatar :person="person" /></button>
              <Avatar v-else :person="editing ? { ...person, ...form, id: person?.id ?? '' } : person!" />
              <template v-if="editing">
                <button type="button" class="circle camera" aria-label="Change photo" title="Change photo" :disabled="saving" :aria-expanded="choosing" @click="choosePhoto"><i class="mdi" :class="saving ? 'mdi-loading mdi-spin' : 'mdi-camera-outline'" /></button>
                <div v-if="choosing" class="photo-menu" role="dialog" aria-label="Profile photo">
                  <template v-if="person">
                    <button type="button" class="pill" @click="choosing = false; photoPicker?.click()"><i class="mdi mdi-tray-arrow-up" /> Upload a photo</button>
                    <template v-if="theirs.length">
                      <p>Or use one of their photos</p>
                      <ul>
                        <li v-for="item in theirs" :key="item.id">
                          <button type="button" :class="{ on: item.id === person.photo_id }" :title="noteOn(item) ? undefined : item.filename"
                            @pointerenter="showNote($event, () => noteOn(item))" @pointerleave="hideNote" @pointerdown="hideNote" :aria-label="'Use ' + item.filename" @click="usePhoto(item)">
                            <img v-if="thumbs[item.id]" :src="thumbs[item.id]" alt="" /><i v-else class="mdi mdi-image-outline" />
                          </button>
                        </li>
                      </ul>
                    </template>
                    <button v-if="person.photo_id" type="button" class="pill plain" @click="choosing = false; setPhoto('')"><i class="mdi mdi-close" /> Remove photo</button>
                  </template>
                  <label v-if="!person?.photo_id">{{ person ? 'Or paste a link' : 'Photo link' }}<input v-model="form.pic" name="pic" placeholder="https://…" /></label>
                </div>
                <input ref="photoPicker" class="files-input" type="file" :accept="ACCEPT.replace(',application/pdf', '')" @change="pickPhoto" />
              </template>
            </div>

            <div v-if="editing" class="pf-who">
              <h2><Inline v-model="form.first_name" name="first_name" placeholder="First name" label="First name" /> <template v-if="!person || person.middle_name"><Inline v-model="form.middle_name" name="middle_name" placeholder="Middle name" label="Middle name" />{{ ' ' }}</template><Inline v-model="form.last_name" name="last_name" placeholder="Last name" label="Last name" /></h2>
              <p class="life"><template v-if="!person?.dod">Born </template><span class="date"><DateInline v-model="form.dob" name="dob" label="Born" /></span><template v-if="!person?.dod">{{ age }} · died </template><template v-else> – </template><span class="date"><DateInline v-model="form.dod" name="dod" label="Died" /></span>{{ person?.dod ? age : '' }}</p>
              <p class="aka">&ZeroWidthSpace;née <Inline v-model="form.maiden_name" name="maiden_name" placeholder="maiden name" label="Maiden name" /> · <span class="keep">“<Inline v-model="form.nickname" name="nickname" placeholder="nickname" label="Nickname" />”</span><template v-if="person && !person.middle_name"> · <Inline v-model="form.middle_name" name="middle_name" placeholder="middle name" label="Middle name" /></template></p>
            </div>
            <div v-else-if="person" :key="person.id" class="pf-who" :class="{ arrived }">
              <h2>{{ fullName(person) }}</h2>
              <p class="life">{{ life.before }}<span class="date">{{ life.dates }}</span>{{ life.after }}</p>
              <!-- Kept as an empty line too, so the name doesn't shift when editing adds these. -->
              <p class="aka">&ZeroWidthSpace;<span v-if="born">née {{ born.surname }}</span>{{ born && person.nickname && person.first_name ? ' · ' : '' }}<template v-if="person.nickname && person.first_name">“{{ person.nickname }}”</template>
              </p>
            </div>
          </div>

          <template v-if="person">
            <div v-if="hook" class="st-hook">
              <button type="button" class="st-lead" :disabled="editing" @click="readStory(hook.story.id)">
                <StoryPhoto v-if="hook.story.photo && !missing.has(hook.story.photo)" :id="hook.story.photo" :owner="hook.owner.id" />
                <strong>{{ heading(hook.story) }}</strong><i class="mdi mdi-arrow-right" />
              </button>
              <button v-if="told.filter(t => !t.story.quiet).length > 1" type="button" class="circle" aria-label="Show another story" title="Show another story" :disabled="editing" @click="another"><i class="mdi mdi-shuffle-variant" /></button>
            </div>
            <div v-else-if="canEdit && !told.length" class="st-hook none">
              <button type="button" class="st-lead" :disabled="editing" @click="tab = 'Stories'"><strong>Tell the first story about {{ first(person) }}</strong><i class="mdi mdi-arrow-right" /></button>
            </div>
          </template>

          <div class="pf-two">
            <section v-if="person" class="pf-timeline">
              <h3>Timeline <button v-if="editing" type="button" class="pill" @click="addEvent"><i class="mdi mdi-plus" /> Add event</button></h3>
              <p v-if="!timeline.length" class="empty">No dates or events recorded.</p>
              <ol class="timeline">
                <li v-for="item in timeline" :key="item.key">
                  <div v-if="item.draft && active === item.key" class="moment open">
                    <time>{{ year(item.date) || '—' }}</time>
                    <i class="mdi" :class="item.icon" aria-hidden="true" />
                    <span>
                      <strong><Pick v-model="item.draft.e.type!" name="event-type" aria-label="What happened" :label="item.draft.e.type ? verb(item.draft.e) : 'What happened?'" :blank="!item.draft.e.type" :options="typeOptions(item.draft.e)" />{{ linking(item.draft.e) ? ' ' : ' · ' }}<Pick
                        :model-value="partner(item.draft.e)?.id ?? ''" name="event-who" aria-label="With" :blank="!partner(item.draft.e)" :options="whoOptions"
                        :label="(linking(item.draft.e) ? '' : 'with ') + (partner(item.draft.e) ? name(partner(item.draft.e)!) : 'someone?')" @update:model-value="setPartner(item.draft.e, $event)" /></strong>
                      <small><span class="date"><DateInline v-model="item.draft.when" name="event-date" label="Date" /></span> · <PlaceField v-model="item.draft.place" :places="data.locations" /></small>
                      <small class="why"><Inline v-model="item.draft.e.note!" name="event-note" multiline placeholder="add a note" label="Note" /></small>
                    </span>
                    <button type="button" class="circle" aria-label="Remove this event" title="Remove this event" @click="dropEvent(item.draft)"><i class="mdi mdi-trash-can-outline" /></button>
                  </div>
                  <component v-else :is="editing ? 'button' : 'div'" :type="editing ? 'button' : undefined" class="moment" @click="editing && openMoment(item.key, partOf($event))">
                    <time data-part="date">{{ year(item.date) || '—' }}</time>
                    <i class="mdi" :class="item.icon" aria-hidden="true" />
                    <span><strong>{{ item.title }}</strong>
                      <small v-if="item.where || (pretty(item.date) && pretty(item.date) !== year(item.date))"><span v-if="pretty(item.date) !== year(item.date)" class="date">{{ pretty(item.date) }}</span>{{ item.where && pretty(item.date) !== year(item.date) ? ' · ' : '' }}{{ item.where }}</small>
                      <small v-if="item.note" class="why" data-part="note">{{ item.note }}</small>
                    </span>
                  </component>
                  <div v-if="attached.get(item.key)?.stories.length || attached.get(item.key)?.files.length || (editing && (active === item.key || item.key === 'born' || item.key === 'died'))" class="ev-with">
                    <span v-for="t in attached.get(item.key)?.stories" :key="t.story.id">
                      <button type="button" class="ev-story" :disabled="editing" @click="readStory(t.story.id)"><i class="mdi mdi-book-open-page-variant-outline" />{{ heading(t.story) }}</button>
                      <button v-if="editing" type="button" class="circle" :aria-label="'Take off the timeline: ' + heading(t.story)" title="Take off the timeline" @click="attach('s:' + t.story.id, '')"><i class="mdi mdi-close" /></button>
                    </span>
                    <span v-for="f in attached.get(item.key)?.files" :key="f.item.id">
                      <EventFile :owner="f.owner" :item="f.item" :theirs="f.theirs" @open="files?.open(f.item.id)" />
                      <button v-if="editing && !f.theirs" type="button" class="circle" :aria-label="'Take off the timeline: ' + f.item.filename" title="Take off the timeline" @click="attach('f:' + f.item.id, '')"><i class="mdi mdi-close" /></button>
                    </span>
                    <small v-if="editing && attachOptions(item).length > 1 && (active === item.key || item.key === 'born' || item.key === 'died')"><Pick model-value="" name="event-attach" aria-label="Attach a story or file" label="attach a story or file" blank :options="attachOptions(item)" @update:model-value="attach($event, item.links[0])" /></small>
                  </div>
                </li>
              </ol>
            </section>

            <div class="pf-side">
              <section v-if="person && (canEdit || ownFiles.length)" class="pf-few">
                <h3>Files <button v-if="canEdit" type="button" class="pill" @click="tab = 'Files'; files?.pick()"><i class="mdi mdi-plus" /> Add</button></h3>
                <ul v-if="few.photos.length" class="few-photos"><li v-for="item in few.photos" :key="item.id"><EventFile :owner="person.id" :item="item" @open="files?.open(item.id)" /></li></ul>
                <EventFile v-for="item in few.papers" :key="item.id" :owner="person.id" :item="item" @open="files?.open(item.id)" />
                <p v-if="!ownFiles.length" class="empty">Nothing here yet.</p>
                <button v-if="ownFiles.length > few.photos.length + few.papers.length" type="button" class="pf-more" @click="tab = 'Files'">See all {{ ownFiles.length }}</button>
              </section>
              <section v-if="editing || person?.note" :class="{ late: !person?.note && person }">
                <h3 id="pf-notes">Notes</h3>
                <p v-if="editing" class="note" :class="{ whole: wholeNote }"><Inline v-model="form.note" name="note" multiline placeholder="Add a note" label="Notes" /></p>
                <template v-else>
                  <p class="note" :class="{ whole: wholeNote }">{{ person!.note }}</p>
                  <button v-if="clippedNote || wholeNote" type="button" class="pf-more" @click="wholeNote = !wholeNote">{{ wholeNote ? 'Show less' : 'Read all' }}</button>
                </template>
              </section>
              <section v-if="person && (canEdit || memories.length)" class="pf-mem">
                <h3 id="pf-question">{{ question }}</h3>
                <template v-if="writing">
                  <textarea v-model="memory" name="memory" rows="3" aria-labelledby="pf-question" />
                  <div class="row">
                    <button type="button" class="pill dark" :disabled="saving" @click="addMemory">{{ saving ? 'Saving…' : 'Save memory' }}</button>
                    <button type="button" class="pill" @click="writing = false; memory = ''">Cancel</button>
                  </div>
                </template>
                <figure v-for="{ item, index } in shown" :key="index">
                  <template v-if="editing">
                    <blockquote :class="{ whole: allMemories }"><Inline v-model="item.text" :name="'memory-' + index" multiline placeholder="Write a memory" label="Memory" /></blockquote>
                    <button type="button" class="circle" aria-label="Delete this memory" title="Delete this memory" @click="draftMemories.splice(index, 1)"><i class="mdi mdi-trash-can-outline" /></button>
                  </template>
                  <blockquote v-else :class="{ whole: allMemories }">{{ item.text }}</blockquote>
                  <figcaption v-if="item.by">{{ item.by }}</figcaption>
                </figure>
                <div class="row">
                  <button v-if="canEdit && !writing" type="button" class="pill" @click="editing ? draftMemory() : (writing = true)"><i class="mdi mdi-plus" /> Add a memory</button>
                  <button v-if="total > NEWEST || (clippedMemory && !editing)" type="button" class="pf-more" @click="allMemories = !allMemories">{{ allMemories ? 'Show fewer' : total > NEWEST ? `See all ${total}` : 'Read all' }}</button>
                </div>
              </section>
              <div v-if="editing && person" class="pf-delete">
                <button type="button" class="pill danger" :class="{ sure }" :disabled="saving" @click="sure ? remove() : (sure = true)"><i class="mdi mdi-trash-can-outline" /> {{ sure ? 'Yes, delete ' + name(person) : 'Delete person' }}</button>
              </div>
            </div>
          </div>

          <Teleport v-if="person" defer to="#pf-rail" :disabled="!wide">
            <div class="pf-family" @keydown.enter.stop="enter">
              <section v-for="group in groups" :key="group.title" :class="{ bare: !group.rows.length }">
                <h3>{{ group.title }}<button v-if="editing && !group.full" type="button" :aria-label="'Add to ' + group.title.toLowerCase()" :title="'Add to ' + group.title.toLowerCase()"
                  @click="emit('add', { kind: group.kind, anchor: person, x: ($event as MouseEvent).clientX, y: ($event as MouseEvent).clientY })"><i class="mdi mdi-plus" /></button></h3>
                <template v-for="row in group.rows" :key="row.who.id">
                  <div v-if="editing && row.kind && activeKin === row.who.id" class="kin-main open">
                    <Avatar :person="row.who" />
                    <span>
                      <strong>{{ name(row.who) }}</strong>
                      <small v-if="row.kind === 'marriage' && row.wed">Married <DateInline v-model="row.wed.when" name="wed-date" label="Married" /> · <Pick
                        :model-value="row.split ? 'yes' : ''" name="split" aria-label="Divorced" :label="row.split ? 'divorced' : 'divorced?'" :blank="!row.split" :options="[['', 'Not divorced'], ['yes', 'Divorced']]" @update:model-value="setSplit(row, !!$event)" />
                        <template v-if="row.split">{{ ' ' }}<DateInline v-model="row.split.when" name="split-date" label="Divorced" /></template></small>
                      <small v-else><template v-if="row.kind === 'child'">{{ year(row.who.dob) ? 'b. ' + year(row.who.dob) + ' · ' : '' }}</template><Pick
                        v-if="row.canSwap" :model-value="row.slot!" name="role" aria-label="Role" :label="row.kind === 'child' ? first(person) + ' is the ' + roles[row.slot!].toLowerCase() : roles[row.slot!]" :options="[['dadId', 'Father'], ['momId', 'Mother']]" @update:model-value="setSlot(row, $event as Slot)" /><template
                        v-else-if="row.kind === 'parent'">{{ roles[row.slot!] }}</template>{{ row.canSwap || row.kind === 'parent' ? ' · ' : '' }}<Pick
                        :model-value="row.adopted ? 'yes' : ''" name="adopted" aria-label="Adopted" :label="row.adopted ? 'adopted' : 'adopted?'" :blank="!row.adopted" :options="[['', 'Not adopted'], ['yes', 'Adopted']]" @update:model-value="setAdopted(row, !!$event)" />
                        <template v-if="row.adopted">{{ ' ' }}<DateInline v-model="row.adopted.when" name="adopted-date" label="Adopted" /></template></small>
                    </span>
                    <button type="button" class="circle" :aria-label="'Remove this relationship with ' + name(row.who)" title="Remove this relationship" @click="unlink(row)"><i class="mdi mdi-link-variant-off" /></button>
                  </div>
                  <button v-else type="button" class="kin-main" :disabled="editing && !row.kind" :title="editing ? (row.kind ? 'Edit this relationship' : 'Siblings come from shared parents') : undefined" @click="openKin(row)">
                    <Avatar :person="row.who" /><span><strong>{{ name(row.who) }}</strong><small v-if="row.detail">{{ row.detail }}</small></span><i v-if="editing && row.kind" class="mdi mdi-pencil-outline" aria-hidden="true" />
                  </button>
                </template>
              </section>
              <p v-if="!groups.length" class="empty">No family connections recorded yet.</p>
            </div>
          </Teleport>
        </div>

        <div v-if="person" v-show="tab === 'Files'" class="pf-files">
          <Files ref="files" :key="person.id" :person-id="person.id" :can-edit="canEdit" :photo-id="person.photo_id ? String(person.photo_id) : ''" :moments="moments" :links="fileLinks" @photo="setPhoto" @link="linkFile" />
        </div>
        <div v-if="person" v-show="tab === 'Stories'" class="pf-stories">
          <Stories ref="stories" :key="person.id" v-model:reading="reading" v-model:dirty="storyDirty" :person="person" :can-edit="canEdit" :me="me" :shown="tab === 'Stories'" :moments="moments"
            @open="emit('open', $event)" @back="tab = 'Details'" @added="files?.added($event)" />
        </div>

        <div v-if="leaving" class="pf-ask" role="alertdialog" aria-label="Unsaved changes">
          <p>You have unsaved changes.</p>
          <button type="button" class="pill danger" @click="discard">Discard</button>
          <button ref="keep" type="button" class="pill" @click="leaving = ''">Keep editing</button>
        </div>
        <p v-else-if="problem" class="pf-ask" role="alert">{{ problem }}</p>
      </aside>
      <nav v-show="person" id="pf-rail" class="pf-rail" aria-label="Family" />
    </div>
  </section>
</template>
