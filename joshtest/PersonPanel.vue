<script setup lang="ts">
import DateInline from './DateInline.vue'
import { lifeDates } from './timeline'
import { parseDate } from './dateInput'
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import { noteFiles, stamp } from './added'
import { useDataStore } from '../src/stores/data'
import type { Event, Person } from '../src/types/models'
import Files from './Files.vue'
import { ACCEPT, asPhoto, contentUrl, isImage, listFiles, shrink, uploadFile, failure, noteOn, type FileItem } from './files'
import Avatar from './Avatar.vue'
import { canAsk, invitesFor, loadAsks } from './asks'
import Stories from './Stories.vue'
import Ask from './Ask.vue'
import { canInvite } from './links'
import StoryPhoto from './StoryPhoto.vue'
import EventFile from './EventFile.vue'
import { bornKey, cover, diedKey, fileEvents, heading, pickHook, storiesOn, toldAbout, heir, type Told } from './stories'
import { handOn } from './handOn'
import Inline from './Inline.vue'
import { glide } from './glide'
import Pick from './Pick.vue'
import PersonPick from './PersonPick.vue'
import EventPick from './EventPick.vue'
import { calledOf, choiceOf, emojiOf, iconOf, type Choice } from './eventTypes'
import PlaceField from './PlaceField.vue'
import { hideNote, showNote } from './hover'
import { name, fullName, birthName } from './names'
import { findPlace, placeLabel } from './places'
import { SLOTS, otherSlot, type Edits, type Link, type Slot } from './edits'

/** `id` null means a new person is being created. */
const props = defineProps<{ id: string | null, focusId?: string, canEdit: boolean, contributor?: boolean, startEditing?: boolean, tools: Edits, me?: string, closing?: boolean, queue?: Told }>()
const emit = defineEmits<{ close: [], turn: [told: Told], gone: [], open: [person: Person], center: [person: Person], created: [person: Person],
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
  if (!p) return ''
  const age = ageAt(p.dob, p.dod)
  if (p.dod) return [pretty(p.dob) || '?', pretty(p.dod)].join(' – ') + (age != null ? ' · aged ' + age : '')
  return p.dob ? 'Born ' + pretty(p.dob) + (age != null && age < 110 ? ' · age ' + age : '') : 'No dates recorded'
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
      return { who, kind: 'marriage', wed, split, detail: (wed && choiceOf(wed.e).called || 'Married') + when(wed) + (split ? ' · divorced' + when(split) : '') }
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

// Two people's events read as a sentence, unless the family has its own word for it: "Married Omar", but "Nikah · with Omar".
const verbs: Record<string, string> = { Marriage: 'Married', Divorce: 'Divorced from', Engagement: 'Engaged to', Separation: 'Separated from' }
const linking = (e: Event) => (e.type === 'Adopted By' || !!verbs[e.type ?? '']) && !choiceOf(e).called
const verb = (e: Event) => !linking(e) ? calledOf(e) || e.category || 'Event' : e.type === 'Adopted By' ? (e.pId === props.id ? 'Adopted by' : 'Adopted') : verbs[e.type!]
const partner = (e: Event) => find(e.pId === props.id ? e.oId : e.pId)
function headline(e: Event) {
  const other = partner(e), who = other ? name(other) : ''
  if (linking(e)) return who ? verb(e) + ' ' + who : verb(e).replace(/ (to|from|by)$/, '')
  return verb(e) + (who ? ' · with ' + who : '')
}
const place = (e: Event) => placeLabel(data.locations.find(l => l.id === e.locId))
const mine = computed(() => data.events.filter(e => e.pId === props.id || e.oId === props.id))
/** An event being edited. `at` is its recorded date; `when` and `place` are the words typed; `spot` holds its row still while it is open. */
interface Draft { id: string, base: string, at: string, spot: string, e: Event, when: string, place: string }
interface Moment { key: string, links: string[], date: string, sort: string, icon: string, emoji: string, title: string, where: string, note: string, draft?: Draft, childBirth?: boolean }
// A birth or death event also answers to the name its plain date had before the event was added.
const linkKeys = (e: Event) => [e.id, ...(e.type === 'Birth' && e.pId ? [bornKey(e.pId)] : []), ...(e.type === 'Death' && e.pId ? [diedKey(e.pId)] : [])]
const timeline = computed<Moment[]>(() => {
  const p = person.value
  if (!p) return []
  // Drafts keep their place in the list while a date is being typed.
  const items: Moment[] = editing.value
    ? drafts.value.map(d => { const date = stored(d.when, d.at) ?? ''; return { key: d.id, links: linkKeys(d.e), date, sort: active.value === d.id ? d.spot : date, icon: iconOf(d.e), emoji: emojiOf(d.e), title: headline(d.e), where: d.place, note: d.e.note ?? '', draft: d } })
    : mine.value.map(e => ({ key: e.id, links: linkKeys(e), date: e.date ?? '', sort: e.date ?? '', icon: iconOf(e), emoji: emojiOf(e), title: headline(e), where: place(e), note: e.note ?? '' }))
  const has = (type: string) => (editing.value ? drafts.value.map(d => d.e) : mine.value).some(e => e.type === type && e.pId === p.id)
  const [dob, dod] = editing.value ? [stored(form.dob, p.dob), stored(form.dod, p.dod)] : [p.dob, p.dod]
  if (dob && !has('Birth')) items.push({ key: 'born', links: [bornKey(p.id)], date: dob, sort: dob, icon: iconOf({ id: '', type: 'Birth' }), emoji: '', title: 'Born', where: '', note: '' })
  if (dod && !has('Death')) items.push({ key: 'died', links: [diedKey(p.id)], date: dod, sort: dod, icon: iconOf({ id: '', type: 'Death' }), emoji: '', title: 'Died', where: '', note: '' })
  // A child's birth belongs to the child. Show it on the parent's timeline without creating a second event.
  const events = editing.value ? drafts.value.map(d => d.e) : mine.value
  for (const child of data.persons) {
    const { dadId, momId } = slotsOf(child)
    if (dadId !== p.id && momId !== p.id) continue
    const title = 'Birth of ' + name(child)
    const recorded = events.find(e => e.type === 'Birth' && e.pId === child.id)
    if (recorded) {
      const row = items.find(item => item.key === recorded.id)
      if (row) row.title = title
      continue
    }
    const birth = data.events.find(e => e.type === 'Birth' && e.pId === child.id)
    const date = child.dob || birth?.date || ''
    if (!date && !birth) continue
    items.push({ key: 'child-birth:' + child.id, links: [], date, sort: date, title, childBirth: true,
      icon: iconOf({ id: '', type: 'Birth' }), emoji: '', where: birth ? place(birth) : '', note: '' })
  }
  return items.sort((a, b) => (a.sort || '9999').localeCompare(b.sort || '9999'))
})

// ---- The folder: tabs ----
const tabs = ['Details', 'Stories'] as const
const tab = ref<typeof tabs[number]>('Details')
// Family sits beside the page on a wide screen and inside Details on a narrow one.
const wideQuery = matchMedia('(min-width: 741px)')
const wide = ref(wideQuery.matches)
const onWide = () => { wide.value = wideQuery.matches }
wideQuery.addEventListener('change', onWide)
onBeforeUnmount(() => wideQuery.removeEventListener('change', onWide))

const first = (p: Person) => p.first_name || p.nickname || name(p)
// Present tense only when there is a birth year, no death, and they could still be alive.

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
const attachOptions = (m: Moment): [string, string][] => [['', 'Choose a story or attachment'],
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
  await attempt(() => data.savePerson({ ...p, file_events: links }))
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
async function readStory(id: string, source: 'details' | 'news' = 'details') {
  tab.value = 'Stories'
  await nextTick()
  stories.value?.open(id, source)
}

watch(() => props.id, () => { tab.value = 'Details'; leaving.value = ''; inviting.value = '' })

// ---- Editing: the same page, where the words themselves can be typed over ----
const editing = ref(false)
const saving = ref(false)
const problem = ref('')
const deleteDialog = ref<HTMLDialogElement>()
const form = reactive({ first_name: '', middle_name: '', last_name: '', maiden_name: '', nickname: '', dob: '', dod: '', pic: '' })
const fields = Object.keys(form) as (keyof typeof form)[]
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
  root.closest('.pf-in')?.querySelectorAll<HTMLElement>('.pf-rail, .pf-side, .timeline').forEach(el => { el.scrollTop = 0 })
}, { flush: 'post' })
let filled = ''
const before = ref('')
const snapshot = () => JSON.stringify([form, draftFiles.value, draftStories.value])
const personChanged = computed(() => editing.value && snapshot() !== before.value)
const unsaved = computed(() => personChanged.value || eventsChanged.value || moves.value.length > 0 || storyDirty.value)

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
/** The folder's page, which everything glides around in. */
const sheet = ref<HTMLElement>()
function addEvent() {
  const d = copyOf({ id: crypto.randomUUID(), type: '', date: '', pId: props.id!, oId: '', locId: '', note: '' })
  // A new event opens right under the button, and moves to its place in time once it is closed.
  void openMoment(d.id, 'type', () => { drafts.value.push(d); drafts.value.at(-1)!.spot = '0000' })
}
/** A new row that was left empty goes away again. */
const tidy = (key = '') => { drafts.value = drafts.value.filter(d => d.id === key || touched(d) || mine.value.some(e => e.id === d.id)) }
/** Opens one event for editing. If one of its words was clicked, typing starts there. */
async function openMoment(key: string, part?: string, first?: () => void) {
  if (key === 'born' || key === 'died') return void focusField(key === 'born' ? 'dob' : 'dod')
  const row = () => page.value?.querySelector<HTMLElement>('.timeline > li.open')
  await glide(sheet.value, () => {
    tidy(key)
    const opened = drafts.value.find(d => d.id === key)
    if (opened) opened.spot = stored(opened.when, opened.at) ?? ''
    first?.()
    active.value = key
  }, () => row()?.scrollIntoView({ block: 'nearest' }))
  // On a touch screen the keyboard would cover the event before it has been seen, so it waits for a tap.
  const field = part || matchMedia('(hover: hover)').matches ? row()?.querySelector<HTMLElement>(`[data-name="event-${part ?? 'date'}"], [name="event-${part ?? 'date'}"]`) : row()
  field?.focus({ preventScroll: true })
  // A new event starts with the question of what it is.
  if (part === 'type') field?.click()
}
/** Puts an open event back among the others. It is saved with everything else. */
function closeMoment() {
  const key = '+' + active.value
  return glide(sheet.value, () => { tidy(); active.value = '' },
    () => [...page.value?.querySelectorAll<HTMLElement>('.timeline > li') ?? []].find(li => li.dataset.glide === key)?.scrollIntoView({ block: 'nearest' }))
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
  draftFiles.value = person.value ? fileEvents(person.value) : {}
  draftStories.value = {}
  // A birth name worked out from their parents is shown on the page, so it can be corrected here too.
  filled = ''
  const p = person.value
  if (!form.maiden_name && born.value) form.maiden_name = filled = born.value.surname
  before.value = snapshot()
  problem.value = ''
  leaving.value = ''
  deleteDialog.value?.close()
  tab.value = 'Details'
  editing.value = true
  arrived.value = false
  if (!p) focusField('first_name')
}
const focusField = (field: string) => nextTick(() => document.querySelector<HTMLElement>(`.pf [data-name="${field}"]`)?.focus())
/** Enter saves from a one-line field; in an event's note it starts a new line. */
function enter(event: KeyboardEvent) {
  const el = event.target as HTMLElement
  if (!el.matches('.ed[contenteditable]') || el.ariaMultiLine === 'true' || event.isComposing) return
  event.preventDefault()
  save()
}
/** Keeps the event at the top of the screen where it is when the page around it gets longer or shorter. */
function holdPlace() {
  const root = page.value, edge = root?.getBoundingClientRect().top ?? 0
  const el = root && root.scrollTop > 90 ? [...root.querySelectorAll<HTMLElement>('.timeline > li')].find(li => li.getBoundingClientRect().bottom > edge + 20) : undefined
  const top = Math.max(el?.getBoundingClientRect().top ?? 0, edge + 20)
  return () => { if (el?.isConnected) root!.scrollTop += el.getBoundingClientRect().top - top }
}
function finish() { void glide(sheet.value, stopEditing, holdPlace()) }
function stopEditing() { editing.value = false; moves.value = []; active.value = activeKin.value = ''; choosing.value = false; leaving.value = ''; problem.value = '' }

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
  if (to === 'close' || !props.id) emit('close')
  else finish()
}
/** Escape steps back one thing at a time: a question, a menu, editing, then the folder. */
function escape() {
  if (deleteDialog.value?.open) {
    if (!saving.value) deleteDialog.value.close()
    return
  }
  if (leaving.value) leaving.value = ''
  else if (inviting.value) { if (!inviteView.value?.escape()) inviting.value = '' }
  else if (tab.value === 'Stories' && stories.value?.escape()) return
  else if (document.querySelector('.place-list')) (document.activeElement as HTMLElement | null)?.blur()
  else if (choosing.value) choosing.value = false
  else if (active.value) void closeMoment()
  else leave(editing.value ? 'reading' : 'close')
}
async function showFiles() {
  tab.value = 'Details'
  await nextTick()
  page.value?.querySelector('.files')?.scrollIntoView({ block: 'nearest' })
}
defineExpose({ escape, leave, readStory, showFiles, show: (to: typeof tabs[number]) => { tab.value = to }, text })
/** Opens the texting screen: straight to a question, or with the choice of what to send. */
function text(how: { choose?: 'all' | 'invite', first?: string } = {}) {
  if (how.choose) { tab.value = 'Details'; inviting.value = how.choose; return }
  tab.value = 'Stories'
  void nextTick(() => stories.value?.ask(how))
}
/** Inviting someone has a screen of its own, opened from their page. It isn't one of their stories. */
const inviting = ref<'' | 'all' | 'invite'>('')
const inviteView = ref<InstanceType<typeof Ask>>()
/** The account someone already has from a texted invite, shown in place of "Invite". */
const access = computed(() => { const i = person.value && invitesFor(person.value.id).find(i => i.status === 'joined'); return i ? 'Joined' : 'Invite' })
onMounted(loadAsks)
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
  if (unclear) { void openMoment(unclear.id, unclear.e.type ? 'date' : 'type'); return void (problem.value = unclear.e.type ? DATES : 'Choose what happened for the new event.') }
  const several = changes.find(d => d.place !== place(d.e) && findPlace(d.place, data.locations).length > 1)
  if (several) { void openMoment(several.id, 'place'); return void (problem.value = `More than one place is called “${several.place.trim()}”. Pick one from the list.`) }
  if (form.pic.trim() && form.pic !== (person.value?.pic ?? '') && !/^https:\/\/|^data:image\//i.test(form.pic.trim())) return void (problem.value = 'A photo link needs to start with https://.')
  if (!await attempt(async () => {
    for (const d of changes) {
      const event: Event = { ...d.e, date: stored(d.when, d.at) ?? '', ...(data.events.some(e => e.id === d.e.id) ? {} : stamp(d.e.id)) }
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
  const moved = told.value.filter(t => draftStories.value[t.story.id] !== undefined)
  if (!await attempt(async () => {
    for (const { owner, story } of moved) {
      await data.saveStory(owner.id, story.id, { ...story, event: draftStories.value[story.id] || undefined })
      delete draftStories.value[story.id]
    }
  })) return
  if (props.id && !personChanged.value && !moves.value.length) return finish()
  const typed = Object.fromEntries(fields.map(key => [key, form[key].trim()])) as typeof form
  // Fields the page doesn't show, such as older notes and memories, are saved back as they were.
  const id = props.id ?? crypto.randomUUID()
  const next: Person = { ...(person.value ?? { id, ...stamp(id) }), ...typed, dob, dod, ...(person.value && moves.value.length ? slotsOf(person.value) : {}) }
  if (Object.keys(draftFiles.value).length || next.file_events) next.file_events = Object.keys(draftFiles.value).length ? { ...draftFiles.value } : undefined
  // An untouched autofill, or one that matches the last name, isn't written to the record.
  const maiden = form.maiden_name.trim()
  if (!maiden || maiden === filled || maiden.toLowerCase() === form.last_name.trim().toLowerCase()) { if (!person.value?.maiden_name || !maiden) next.maiden_name = undefined }
  if (!await attempt(() => data.savePerson(next))) return
  if (!props.id) emit('created', next)
  else finish()
}
// Profile photo: a small copy goes into the person's files, and the record points at it.
const files = ref<InstanceType<typeof Files>>()
const storyPhotos = computed(() => person.value ? storiesOn(person.value).flatMap(s => s.photos ?? []) : [])
async function removedAttachment(id: string) {
  const p = person.value
  if (!p) return
  delete draftFiles.value[id]
  delete thumbs[id]
  theirs.value = theirs.value.filter(item => item.id !== id)
  const links = fileEvents(p)
  const marks = { ...p.files_added as Record<string, unknown> }
  const needsSave = p.photo_id === id || id in links || id in marks
  delete links[id]
  delete marks[id]
  const cleaned = await attempt(async () => {
    if (needsSave) await data.savePerson({ ...p, photo_id: p.photo_id === id ? undefined : p.photo_id, file_events: links, files_added: marks })
    for (const story of storiesOn(p)) {
      if (story.photos?.includes(id)) await data.saveStory(p.id, story.id, { ...story, photos: story.photos.filter(photo => photo !== id) })
    }
  })
  if (!cleaned) problem.value = 'The attachment was deleted, but its references could not be updated. Reload and check the person’s details.'
}
const photoPicker = ref<HTMLInputElement>()
async function setPhoto(id: string) {
  const p = person.value
  if (!p) return
  await attempt(() => data.savePerson({ ...p, photo_id: id || undefined }))
}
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
    await noteFiles(p.id, [item.id])
  } catch (err) { problem.value = failure(err, 'Couldn’t add that photo.') } finally { saving.value = false; if (photoPicker.value) photoPicker.value.value = '' }
}
/** Stories about nobody else go with them. The rest are kept by someone who's in them. */
const lost = computed(() => person.value ? storiesOn(person.value).filter(s => !heir(s, person.value!.id, data.persons)).length : 0)
async function remove() {
  if (saving.value || !deleteDialog.value?.open) return
  deleteDialog.value.close()
  const p = person.value
  const confirmed = lost.value
  if (p && await attempt(async () => {
    await handOn(p, data)
    if (storiesOn(p).length !== confirmed) throw new Error('Stories changed. Review them before deleting.')
    await data.deletePerson(p.id, confirmed > 0)
  })) emit('gone')
}
function cancel() { if (props.id) finish(); else emit('close') }

function setType(e: Event, choice: Choice) {
  delete e.called
  delete e.emoji
  delete e.quiet
  Object.assign(e, choice)
}
const age = computed(() => {
  const dob = stored(form.dob, person.value?.dob) ?? '', dod = stored(form.dod, person.value?.dod) ?? ''
  const n = ageAt(dob, dod)
  return n == null || (!dod && n >= 110) ? '' : (dod ? ' · aged ' : ' · age ') + n
})
function openKin(row: Kin) {
  if (!editing.value) return void emit('open', row.who)
  void glide(sheet.value, () => { activeKin.value = row.who.id }).then(() => {
    const el = document.querySelector('.kin-main.open')
    el?.scrollIntoView({ block: 'nearest' })
    el?.querySelector<HTMLElement>('.ed[contenteditable], select')?.focus({ preventScroll: true })
  })
}

// ---- Fitting on one screen ----
// A large family switches to tighter rows only when it really doesn't fit.
const dense = ref(false)
const clipped = (el: Element) => el.scrollHeight > el.clientHeight + 1
async function fit() {
  // Editing always has the roomy rows, and scrolls if it has to.
  dense.value = false
  await nextTick()
  const root = page.value
  if (!root) return
  const rail = document.getElementById('pf-rail')
  if (!editing.value) dense.value = wide.value && !!rail && clipped(rail)
}
watch([() => props.id, groups, editing, wide], fit, { flush: 'post' })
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
        <button v-for="item in tabs" :key="item" type="button" :class="{ on: tab === item }" :aria-pressed="tab === item" @click="tab = item; inviting = ''">{{ item }}<svg viewBox="0 0 65.95 53.76" preserveAspectRatio="none" aria-hidden="true"><path d="M0 0C34.4 0 40 38.4 65.95 53.76H0Z" /></svg></button>
      </template>
      <span v-else class="on">New person<svg viewBox="0 0 65.95 53.76" preserveAspectRatio="none" aria-hidden="true"><path d="M0 0C34.4 0 40 38.4 65.95 53.76H0Z" /></svg></span>
    </div>
  </Teleport>
  <section class="pf" :class="{ dense, editing, scrolled, closing, fresh: !person, solo: tab === 'Stories' || !!inviting }" :aria-label="person ? name(person) : 'New person'">
    <div ref="sheet" class="pf-in">
      <aside class="drawer">
        <header v-show="!(tab === 'Stories' && reading)" class="pf-bar">
          <p>{{ !person ? 'New person' : scrolled || inviting || tab !== 'Details' ? name(person) : editing ? 'Editing' : '' }}</p>
          <template v-if="editing">
            <button type="button" class="pill" :disabled="saving" @click="cancel">Cancel</button>
            <button type="button" class="pill accent" :disabled="saving" @click="save">{{ saving ? 'Saving…' : person ? 'Save' : 'Add person' }}</button>
          </template>
          <template v-else-if="person && tab === 'Details' && !inviting">
            <button v-if="person.id !== focusId" type="button" class="circle" aria-label="Show on tree" title="Show on tree" @click="showOnTree"><i class="mdi mdi-crosshairs-gps" /></button>
            <button v-if="canEdit && canInvite && canAsk(person) && name(person) !== me" type="button" class="pill" @click="text({ choose: 'invite' })"><i class="mdi mdi-message-outline" />{{ access }}</button>
            <button v-if="canEdit" type="button" class="pill" @click="glide(sheet, begin, holdPlace())"><i class="mdi mdi-pencil-outline" />Edit</button>
          </template>
          <button type="button" class="circle close" aria-label="Close" title="Close" @click="leave('close')"><i class="mdi mdi-close" /></button>
        </header>

        <div v-show="tab === 'Details' && !inviting" ref="page" class="pf-page" @scroll.passive="scrolled = page!.scrollTop > 90" @keydown.enter="enter">
          <div class="hero">
            <div class="portrait" data-glide="portrait">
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
              <h2 data-glide="name"><Inline v-model="form.first_name" name="first_name" placeholder="First name" label="First name" /> <template v-if="person?.middle_name"><Inline v-model="form.middle_name" name="middle_name" placeholder="Middle name" label="Middle name" />{{ ' ' }}</template><Inline v-model="form.last_name" name="last_name" placeholder="Last name" label="Last name" /></h2>
              <div class="facts" data-glide="facts">
                <div><small>Born{{ form.dod.trim() ? '' : age }}</small><DateInline v-model="form.dob" name="dob" label="Born" /></div>
                <div><small>Died{{ form.dod.trim() ? age : '' }}</small><DateInline v-model="form.dod" name="dod" label="Died" /></div>
                <div v-if="!person?.middle_name"><small>Middle name</small><Inline v-model="form.middle_name" name="middle_name" placeholder="add one" label="Middle name" /></div>
                <div><small>Maiden name</small><Inline v-model="form.maiden_name" name="maiden_name" placeholder="add one" label="Maiden name" /></div>
                <div><small>Nickname</small><Inline v-model="form.nickname" name="nickname" placeholder="add one" label="Nickname" /></div>
              </div>
            </div>
            <div v-else-if="person" :key="person.id" class="pf-who" :class="{ arrived }">
              <h2 data-glide="name">{{ fullName(person) }}</h2>
              <p class="life" data-glide="life">{{ life }}</p>
              <p v-if="born || (person.nickname && person.first_name)" class="aka" data-glide="aka"><span v-if="born">née {{ born.surname }}</span>{{ born && person.nickname && person.first_name ? ' · ' : '' }}<template v-if="person.nickname && person.first_name">“{{ person.nickname }}”</template></p>
            </div>
          </div>

          <!-- The story steps aside while editing, since it can't be opened then. -->
          <template v-if="person && !editing">
            <div v-if="hook" class="st-hook" data-glide="hook">
              <button type="button" class="st-lead" @click="readStory(hook.story.id)">
                <StoryPhoto v-if="cover(hook.story)" :id="cover(hook.story)!" :owner="hook.owner.id" />
                <strong>{{ heading(hook.story) }}</strong><i class="mdi mdi-arrow-right" />
              </button>
              <button v-if="told.filter(t => !t.story.quiet).length > 1" type="button" class="circle" aria-label="Show another story" title="Show another story" @click="another"><i class="mdi mdi-shuffle-variant" /></button>
            </div>
            <div v-else-if="(canEdit || contributor) && !told.length" class="st-hook none" data-glide="hook">
              <button type="button" class="st-lead" @click="tab = 'Stories'"><strong>Tell the first story about {{ first(person) }}</strong><i class="mdi mdi-arrow-right" /></button>
            </div>
          </template>

          <div class="pf-two">
            <section v-if="person" class="pf-timeline">
              <h3 data-glide="timeline">Timeline <button v-if="editing" type="button" class="pill" @click="addEvent"><i class="mdi mdi-plus" /> Add event</button></h3>
              <p v-if="!timeline.length" class="empty">No dates or events recorded.</p>
              <ol class="timeline">
                <li v-for="item in timeline" :key="item.key" :data-glide="'+' + item.key" :class="{ open: item.draft && active === item.key }" :tabindex="item.draft && active === item.key ? -1 : undefined">
                  <div v-if="item.draft && active === item.key" class="ev-edit">
                    <p class="ev-what"><i v-if="item.emoji" class="emoji" aria-hidden="true">{{ item.emoji }}</i><i v-else class="mdi" :class="item.icon" aria-hidden="true" />
                      <EventPick class="ed pick" :class="{ blank: !item.draft.e.type }" name="event-type" :model-value="choiceOf(item.draft.e)" :events="[...data.events, ...drafts.map(d => d.e)]"
                        @update:model-value="setType(item.draft.e, $event)">{{ item.draft.e.type ? verb(item.draft.e) : 'What happened?' }}</EventPick></p>
                    <div><i class="mdi mdi-account-outline" aria-hidden="true" /><PersonPick class="ed pick" :class="{ blank: !partner(item.draft.e) }" name="event-who" :near="person" :except="[person.id]" none="Nobody else"
                      :model-value="partner(item.draft.e)?.id ?? ''" @update:model-value="setPartner(item.draft.e, $event)">{{ partner(item.draft.e) ? (linking(item.draft.e) ? '' : 'with ') + name(partner(item.draft.e)!) : linking(item.draft.e) ? 'choose who' : 'with someone?' }}</PersonPick></div>
                    <div><i class="mdi mdi-calendar-blank-outline" aria-hidden="true" /><DateInline v-model="item.draft.when" name="event-date" label="Date" /></div>
                    <div><i class="mdi mdi-map-marker-outline" aria-hidden="true" /><PlaceField v-model="item.draft.place" :places="data.locations" /></div>
                    <div class="why"><i class="mdi mdi-text" aria-hidden="true" /><Inline v-model="item.draft.e.note!" name="event-note" multiline placeholder="add a note" label="Note" /></div>
                  </div>
                  <component v-else :is="editing && !item.childBirth ? 'button' : 'div'" :type="editing && !item.childBirth ? 'button' : undefined" class="moment" @click="editing && !item.childBirth && openMoment(item.key, partOf($event))">
                    <time data-part="date">{{ year(item.date) || '—' }}</time>
                    <i v-if="item.emoji" class="emoji" aria-hidden="true">{{ item.emoji }}</i><i v-else class="mdi" :class="item.icon" aria-hidden="true" />
                    <span><strong>{{ item.title }}</strong>
                      <small v-if="item.where || (pretty(item.date) && pretty(item.date) !== year(item.date))"><span v-if="pretty(item.date) !== year(item.date)" class="date">{{ pretty(item.date) }}</span>{{ item.where && pretty(item.date) !== year(item.date) ? ' · ' : '' }}{{ item.where }}</small>
                      <small v-if="item.note" class="why" data-part="note">{{ item.note }}</small>
                    </span>
                  </component>
                  <div v-if="attached.get(item.key)?.stories.length || attached.get(item.key)?.files.length || (editing && (active === item.key || item.key === 'born' || item.key === 'died'))" class="ev-with">
                    <i v-if="item.draft && active === item.key" class="mdi mdi-paperclip" aria-hidden="true" />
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
                  <div v-if="item.draft && active === item.key" class="ev-end">
                    <button type="button" class="pill danger" @click="glide(sheet, () => dropEvent(item.draft!))"><i class="mdi mdi-trash-can-outline" /> Remove</button>
                    <button type="button" class="pill dark" @click="closeMoment">Done</button>
                  </div>
                </li>
              </ol>
            </section>

            <div class="pf-side">
              <Files v-if="person" ref="files" data-glide="files" data-glide-width :key="person.id" :person-id="person.id" :can-edit="canEdit" :editing="editing" :story-photos="storyPhotos" :photo-id="person.photo_id ? String(person.photo_id) : ''" :moments="moments" :links="fileLinks" @photo="setPhoto" @link="linkFile" @removed="removedAttachment" />
              <div v-if="editing && person" class="pf-delete" data-glide="delete">
                <button type="button" class="pill danger" :disabled="saving" @click="deleteDialog?.showModal()"><i class="mdi mdi-trash-can-outline" /> Delete person</button>
                <dialog ref="deleteDialog" class="person-delete-dialog" aria-labelledby="delete-heading" @keydown.esc.stop>
                  <h2 id="delete-heading">Delete {{ name(person) }}?</h2>
                  <p>This permanently deletes this person and their attachments. It cannot be undone.</p>
                  <p v-if="lost">{{ lost }} {{ lost === 1 ? 'story will' : 'stories will' }} also be permanently deleted.</p>
                  <div>
                    <button type="button" class="pill dark" autofocus @click="deleteDialog?.close()">Cancel</button>
                    <button type="button" class="pill danger sure" @click="remove">Delete permanently</button>
                  </div>
                </dialog>
              </div>
            </div>
          </div>

          <Teleport v-if="person" defer to="#pf-rail" :disabled="!wide">
            <div class="pf-family" :data-glide="wide ? undefined : 'family'" @keydown.enter.stop="enter">
              <section v-for="group in groups" :key="group.title" :class="{ bare: !group.rows.length }">
                <h3>{{ group.title }}<button v-if="editing && !group.full" type="button" :aria-label="'Add to ' + group.title.toLowerCase()" :title="'Add to ' + group.title.toLowerCase()"
                  @click="emit('add', { kind: group.kind, anchor: person, x: ($event as MouseEvent).clientX, y: ($event as MouseEvent).clientY })"><i class="mdi mdi-plus" /></button></h3>
                <template v-for="row in group.rows" :key="row.who.id">
                  <div v-if="editing && row.kind && activeKin === row.who.id" :data-glide="'~' + group.title + row.who.id" class="kin-main open">
                    <Avatar :person="row.who" />
                    <span>
                      <strong>{{ name(row.who) }}</strong>
                      <small v-if="row.kind === 'marriage' && row.wed">{{ choiceOf(row.wed.e).called || 'Married' }} <DateInline v-model="row.wed.when" name="wed-date" label="Married" /> · <Pick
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
                  <button v-else type="button" :data-glide="'~' + group.title + row.who.id" class="kin-main" :disabled="editing && !row.kind" :title="editing ? (row.kind ? 'Edit this relationship' : 'Siblings come from shared parents') : undefined" @click="openKin(row)">
                    <Avatar :person="row.who" /><span><strong>{{ name(row.who) }}</strong><small v-if="row.detail">{{ row.detail }}</small></span><i v-if="editing && row.kind" class="mdi mdi-pencil-outline" aria-hidden="true" />
                  </button>
                </template>
              </section>
              <p v-if="!groups.length" class="empty">No family connections recorded yet.</p>
            </div>
          </Teleport>
        </div>

        <div v-if="person && inviting" class="pf-stories">
          <Ask ref="inviteView" :key="person.id" :person="person" :me="me" :choose="inviting" @done="inviting = ''" />
        </div>

        <div v-if="person" v-show="tab === 'Stories'" class="pf-stories">
          <Stories :contributor="contributor" ref="stories" :key="person.id" v-model:reading="reading" v-model:dirty="storyDirty" :person="person" :can-edit="canEdit" :me="me" :shown="tab === 'Stories'" :moments="moments" :queue="queue"
            @open="emit('open', $event)" @back="tab = 'Details'" @home="leave('close')" @turn="emit('turn', $event)" @added="files?.added($event)" />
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
