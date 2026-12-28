<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import { useDataStore } from '../src/stores/data'
import type { Event, Person } from '../src/types/models'
import Files from './Files.vue'
import { ACCEPT, asPhoto, contentUrl, isImage, listFiles, shrink, uploadFile, failure, type FileItem } from './files'
import Avatar from './Avatar.vue'
import { name, option, birthName } from './names'
import { SLOTS, type Edits, type Link } from './edits'
import type { Relink } from './LinkEditor.vue'

/** `id` null means a new person is being created. */
const props = defineProps<{ id: string | null, focusId?: string, canEdit: boolean, startEditing?: boolean, tools: Edits, me?: string }>()
const emit = defineEmits<{ close: [], open: [person: Person], center: [person: Person], relink: [link: Relink], created: [person: Person],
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
const year = (date?: string) => date?.match(/^\d{4}/)?.[0] ?? ''
function ageAt(dob?: string, at?: string) {
  if (!year(dob)) return null
  const end = at || new Date().toISOString().slice(0, 10)
  if (!year(end)) return null
  const whole = dob!.length >= 10 && end.length >= 10
  return +year(end) - +year(dob) - (whole && end.slice(5) < dob!.slice(5) ? 1 : 0)
}
const life = computed(() => {
  const p = person.value
  if (!p) return ''
  const age = ageAt(p.dob, p.dod)
  if (p.dod) return [pretty(p.dob) || '?', pretty(p.dod)].join(' – ') + (age != null ? ' · aged ' + age : '')
  return p.dob ? 'Born ' + pretty(p.dob) + (age != null && age < 110 ? ' · age ' + age : '') : 'No dates recorded'
})

const family = computed(() => {
  const p = person.value
  if (!p) return []
  const parents = SLOTS.map(slot => ({ slot, who: find(p[slot]) })).filter((x): x is { slot: typeof SLOTS[number], who: Person } => !!x.who)
  const partners = props.tools.spouses(p)
  const children = data.persons.filter(c => c.dadId === p.id || c.momId === p.id)
  const siblings = parents.length ? data.persons.filter(s => s.id !== p.id && parents.some(({ slot, who }) => s[slot] === who.id)) : []
  const adopted = (parent: Person, child: Person) => { const a = props.tools.adoptionOf(parent, child); return a ? ' · adopted' + (year(a.date) ? ' ' + year(a.date) : '') : '' }
  const row = (who: Person, detail: string, link?: Relink) => ({ who, detail, link })
  return [
    { title: 'Parents', kind: 'parent' as Link, full: parents.length > 1, rows: parents.map(({ slot, who }) => row(who, (slot === 'dadId' ? 'Father' : 'Mother') + adopted(who, p), { kind: 'parent', a: who, b: p, x: 0, y: 0 })) },
    { title: 'Partners', kind: 'spouse' as Link, full: false, rows: partners.map(who => {
      const { wed, split } = props.tools.marriageOf(p, who)
      return row(who, ['Married' + (year(wed?.date) ? ' ' + year(wed?.date) : ''), split && 'divorced' + (year(split.date) ? ' ' + year(split.date) : '')].filter(Boolean).join(' · '),
        { kind: 'marriage', a: p, b: who, x: 0, y: 0 })
    }) },
    { title: 'Siblings', kind: 'sibling' as Link, full: false, rows: siblings.map(who => row(who, parents.every(({ slot, who: parent }) => who[slot] === parent.id) ? '' : 'Half-sibling')) },
    { title: 'Children', kind: 'child' as Link, full: false, rows: children.map(who => row(who, (year(who.dob) ? 'b. ' + year(who.dob) : '') + adopted(p, who), { kind: 'parent', a: p, b: who, x: 0, y: 0 })) },
  ]
})
// While editing, empty groups stay so someone can be added to them.
const groups = computed(() => family.value.filter(group => group.rows.length || (editing.value && !group.full)))

const icons: Record<string, string> = { Birth: 'mdi-baby-face-outline', Death: 'mdi-flower-outline', Marriage: 'mdi-heart', Divorce: 'mdi-heart-broken',
  'Adopted By': 'mdi-home-heart', Baptism: 'mdi-water-outline', Confirmation: 'mdi-water-outline', Move: 'mdi-map-marker-path', Enlist: 'mdi-shield-outline',
  Graduation: 'mdi-school-outline', Employment: 'mdi-briefcase-outline', Retirement: 'mdi-briefcase-outline', Citizenship: 'mdi-passport', Funeral: 'mdi-candle' }
function headline(e: Event, p: Person) {
  const other = find(e.pId === p.id ? e.oId : e.pId)
  const who = other ? name(other) : ''
  if (e.type === 'Marriage') return 'Married ' + who
  if (e.type === 'Divorce') return 'Divorced from ' + who
  if (e.type === 'Adopted By') return e.pId === p.id ? 'Adopted by ' + who : 'Adopted ' + who
  return (e.type || e.category || 'Event') + (who ? ' · with ' + who : '')
}
const place = (e: Event) => { const l = data.locations.find(l => l.id === e.locId); return l ? [l.name, l.city, l.state].filter(Boolean).join(', ') : '' }
const mine = computed(() => data.events.filter(e => e.pId === props.id || e.oId === props.id))
const timeline = computed(() => {
  const p = person.value
  if (!p) return []
  const has = (type: string) => mine.value.some(e => e.type === type && e.pId === p.id)
  const items = mine.value.map(e => ({ key: e.id, date: e.date ?? '', icon: icons[e.type ?? ''] ?? 'mdi-calendar-blank-outline', title: headline(e, p), where: place(e), note: e.note ?? '', event: e as Event | null }))
  if (p.dob && !has('Birth')) items.push({ key: 'born', date: p.dob, icon: icons.Birth, title: 'Born', where: '', note: '', event: null })
  if (p.dod && !has('Death')) items.push({ key: 'died', date: p.dod, icon: icons.Death, title: 'Died', where: '', note: '', event: null })
  return items.sort((a, b) => (a.date || '9999').localeCompare(b.date || '9999'))
})

// ---- The folder: tabs and memories ----
const tabs = ['Details', 'Files'] as const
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

// ---- Editing: the same page, with its text turned into fields ----
const editing = ref(false)
const saving = ref(false)
const problem = ref('')
const sure = ref(false)
const form = reactive({ first_name: '', middle_name: '', last_name: '', maiden_name: '', nickname: '', dob: '', dod: '', pic: '', note: '' })
const fields = Object.keys(form) as (keyof typeof form)[]
const draftMemories = ref<Memory[]>([])
const page = ref<HTMLElement>()
let filled = ''
const before = ref('')
const snapshot = () => JSON.stringify([form, draftMemories.value])
const personChanged = computed(() => editing.value && snapshot() !== before.value)
const draft = ref<Event | null>(null)
const draftBefore = ref('')
const eventChanged = computed(() => !!draft.value && JSON.stringify(draft.value) !== draftBefore.value)
const unsaved = computed(() => personChanged.value || eventChanged.value || (writing.value && !!memory.value.trim()))
function begin() {
  for (const key of fields) form[key] = (person.value?.[key] as string | undefined) ?? ''
  draftMemories.value = memories.value.map(m => ({ ...m }))
  // With none recorded, show the one read from their parents so it can be seen and corrected.
  filled = ''
  const p = person.value, parent = p && (find(p.dadId) ?? find(p.momId))
  if (p && !form.maiden_name && parent) form.maiden_name = filled = born.value?.surname ?? parent.last_name ?? ''
  before.value = snapshot()
  problem.value = ''
  leaving.value = ''
  sure.value = false
  draft.value = null
  // A memory being typed carries over into the fields rather than vanishing.
  if (writing.value && memory.value.trim()) draftMemories.value.push(freshMemory(memory.value.trim()))
  writing.value = false
  memory.value = ''
  tab.value = 'Details'
  editing.value = true
  // On a touch screen this would throw the keyboard over the page, so only a new person starts there.
  if (!p || matchMedia('(pointer: fine)').matches) focusField('first_name')
}
const focusField = (field: string) => nextTick(() => page.value?.querySelector<HTMLInputElement>(`[name="${field}"]`)?.focus())
const freshMemory = (text: string): Memory => ({ text, date: new Date().toISOString().slice(0, 10), ...(props.me ? { by: props.me } : {}) })
function draftMemory() {
  draftMemories.value.push(freshMemory(''))
  focusField('memory-' + (draftMemories.value.length - 1))
}
function finish() { editing.value = false; draft.value = null; choosing.value = false; leaving.value = ''; problem.value = '' }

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
/** Escape steps back one thing at a time: a question, a menu, an open event, editing, then the folder. */
function escape() {
  if (leaving.value) leaving.value = ''
  else if (choosing.value) choosing.value = false
  else if (draft.value && !eventChanged.value) draft.value = null
  else if (writing.value && !memory.value.trim()) writing.value = false
  else leave(editing.value || writing.value ? 'reading' : 'close')
}
defineExpose({ escape, leave })
const okDate = (date: string) => !date || /^\d{4}(-\d{2}(-\d{2})?)?$/.test(date)
async function attempt(action: () => Promise<unknown>) {
  saving.value = true
  problem.value = ''
  try { await action(); return true } catch { problem.value = 'Couldn’t save. Check your connection and try again.'; return false } finally { saving.value = false }
}
async function save() {
  if (!okDate(form.dob) || !okDate(form.dod)) return void (problem.value = 'Dates need to be a year or YYYY-MM-DD.')
  if (!form.first_name.trim() && !form.last_name.trim() && !form.nickname.trim()) return void (problem.value = 'Add at least a name.')
  // An event left open is saved too, so nothing typed on the page is dropped.
  if (eventChanged.value && !await saveEvent()) return
  if (props.id && !personChanged.value) return finish()
  const next: Person = { ...(person.value ?? { id: crypto.randomUUID() }), ...form }
  const kept = draftMemories.value.filter(m => m.text.trim()).map(m => ({ ...m, text: m.text.trim() }))
  if (kept.length || next.memories) next.memories = kept.length ? kept : undefined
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
  if (p && await attempt(() => data.deletePerson(p.id))) emit('close')
}
function cancel() { if (props.id) finish(); else emit('close') }

const types = ['Adopted By', 'Baptism', 'Birth', 'Citizenship', 'Confirmation', 'Death', 'Marriage', 'Divorce', 'Employment', 'Enlist', 'Funeral', 'Graduation', 'Move', 'Retirement']
const others = computed(() => [...data.persons].filter(p => p.id !== props.id).sort((a, b) => name(a).localeCompare(name(b))))
const sureEvent = ref(false)
function editEvent(e?: Event | null) {
  draft.value = e ? { ...e } : { id: '', type: 'Birth', date: '', pId: props.id!, oId: '', locId: '', note: '' }
  draftBefore.value = JSON.stringify(draft.value)
  sureEvent.value = false
  nextTick(() => page.value?.querySelector('.event-form')?.scrollIntoView({ block: 'nearest' }))
}
// Birth and death without an event of their own come from the dates at the top.
function editItem(item: { key: string, event: Event | null }) {
  if (eventChanged.value) return void (problem.value = 'Save or cancel the open event first.')
  if (item.event) editEvent(item.event)
  else focusField(item.key === 'born' ? 'dob' : 'dod')
}
async function saveEvent() {
  const e = draft.value
  if (!e) return false
  if (!okDate(e.date ?? '')) { problem.value = 'Dates need to be a year or YYYY-MM-DD.'; return false }
  if (!await attempt(() => data.saveEvent({ ...e, id: e.id || crypto.randomUUID() }))) return false
  draft.value = null
  return true
}
async function removeEvent() {
  const id = draft.value?.id
  if (!id) return void (draft.value = null)
  if (!sureEvent.value) return void (sureEvent.value = true)
  if (await attempt(() => data.deleteEvent(id))) draft.value = null
}
const openKin = (who: Person, link: Relink | undefined, event: MouseEvent) => {
  if (!editing.value) emit('open', who)
  else if (link) emit('relink', { ...link, x: event.clientX, y: event.clientY })
}

// ---- Fitting on one screen ----
// A large family switches to tighter rows, and long text gets a "See all", only when it really doesn't fit.
const dense = ref(false)
const clippedNote = ref(false)
const clippedMemory = ref(false)
const clipped = (el: Element) => el.scrollHeight > el.clientHeight + 1
async function fit() {
  dense.value = false
  await nextTick()
  const root = page.value
  if (!root) return
  const rail = document.getElementById('pf-rail')
  dense.value = wide.value && !!rail && clipped(rail)
  if (!wholeNote.value) clippedNote.value = [...root.querySelectorAll('.note')].some(clipped)
  if (!allMemories.value) clippedMemory.value = [...root.querySelectorAll('blockquote')].some(clipped)
}
watch([() => props.id, groups, shown, editing, wide, () => person.value?.note, wholeNote], fit, { flush: 'post' })
onMounted(() => { fit(); addEventListener('resize', fit) })
onBeforeUnmount(() => removeEventListener('resize', fit))
watch(() => [props.id, props.startEditing], () => { editing.value = false; if (!props.id || props.startEditing) begin() }, { immediate: true })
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
  <section class="pf" :class="{ dense, editing, fresh: !person }" :aria-label="person ? name(person) : 'New person'">
    <div class="pf-in">
      <aside class="drawer">
        <header class="pf-bar">
          <p>{{ !person ? 'New person' : editing ? 'Editing' : tab === 'Files' ? name(person) : life }}</p>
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

        <div v-show="tab === 'Details'" ref="page" class="pf-page">
          <div class="hero">
            <div class="portrait pol">
              <Avatar :person="editing ? { ...person, ...form, id: person?.id ?? '' } : person!" />
              <p>{{ year(editing ? form.dob : person?.dob) }}</p>
              <template v-if="editing">
                <button type="button" class="circle camera" aria-label="Change photo" title="Change photo" :disabled="saving" :aria-expanded="choosing" @click="choosePhoto"><i class="mdi" :class="saving ? 'mdi-loading mdi-spin' : 'mdi-camera-outline'" /></button>
                <div v-if="choosing" class="photo-menu" role="dialog" aria-label="Profile photo">
                  <template v-if="person">
                    <button type="button" class="pill" @click="choosing = false; photoPicker?.click()"><i class="mdi mdi-tray-arrow-up" /> Upload a photo</button>
                    <template v-if="theirs.length">
                      <p>Or use one of their photos</p>
                      <ul>
                        <li v-for="item in theirs" :key="item.id">
                          <button type="button" :class="{ on: item.id === person.photo_id }" :title="item.filename" :aria-label="'Use ' + item.filename" @click="usePhoto(item)">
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

            <div v-if="editing" class="pf-fields" @keydown.enter.prevent="save">
              <label class="big">First name<input v-model="form.first_name" name="first_name" autocomplete="off" /></label>
              <label class="big">Middle name<input v-model="form.middle_name" name="middle_name" autocomplete="off" /></label>
              <label class="big">Last name<input v-model="form.last_name" name="last_name" autocomplete="off" /></label>
              <label>Maiden name<input v-model="form.maiden_name" name="maiden_name" autocomplete="off" /></label>
              <label>Nickname<input v-model="form.nickname" name="nickname" autocomplete="off" /></label>
              <label>Born<input v-model="form.dob" name="dob" placeholder="YYYY-MM-DD" :aria-invalid="!okDate(form.dob)" /></label>
              <label>Died<input v-model="form.dod" name="dod" placeholder="YYYY-MM-DD" :aria-invalid="!okDate(form.dod)" /></label>
            </div>
            <div v-else-if="person" class="pf-who">
              <h2>{{ name(person) }}</h2>
              <p class="life">{{ life }}</p>
              <p v-if="born || (person.nickname && person.first_name)" class="aka">
                <span v-if="born">née {{ born.surname }}</span>{{ born && person.nickname && person.first_name ? ' · ' : '' }}<template v-if="person.nickname && person.first_name">“{{ person.nickname }}”</template>
              </p>
            </div>
          </div>

          <div class="pf-two">
            <section v-if="person" class="pf-timeline">
              <h3>Timeline <button v-if="editing && !draft" type="button" class="pill" @click="editEvent()"><i class="mdi mdi-plus" /> Add event</button></h3>
              <p v-if="!timeline.length && !draft" class="empty">No dates or events recorded.</p>
              <ol class="timeline">
                <template v-for="item in [...(draft && !draft.id ? [null] : []), ...timeline]" :key="item?.key ?? 'new'">
                  <li v-if="editing && draft && (item ? item.event?.id === draft.id : true)" class="event-form">
                    <div class="pair">
                      <label>Type<select v-model="draft.type" name="type"><option v-for="type in types" :key="type">{{ type }}</option></select></label>
                      <label>Date<input v-model="draft.date" name="event-date" placeholder="YYYY-MM-DD" :aria-invalid="!okDate(draft.date ?? '')" /></label>
                      <label>With<select v-model="draft.oId" name="oId"><option value="">Nobody else</option><option v-for="p in others" :key="p.id" :value="p.id">{{ option(p, data.persons) }}</option></select></label>
                      <label v-if="data.locations.length">Place<select v-model="draft.locId" name="locId"><option value="">Not recorded</option>
                        <option v-for="l in data.locations" :key="l.id" :value="l.id">{{ [l.name, l.city].filter(Boolean).join(', ') }}</option></select></label>
                    </div>
                    <label>Note<input v-model="draft.note" name="event-note" /></label>
                    <div class="row">
                      <button v-if="draft.id" type="button" class="pill danger" :class="{ sure: sureEvent }" :disabled="saving" @click="removeEvent">{{ sureEvent ? 'Yes, delete' : 'Delete' }}</button>
                      <span class="spacer" />
                      <button type="button" class="pill" @click="draft = null">Cancel</button>
                      <button type="button" class="pill dark" :disabled="saving" @click="saveEvent">{{ draft.id ? 'Save event' : 'Add event' }}</button>
                    </div>
                  </li>
                  <li v-else-if="item">
                    <component :is="editing ? 'button' : 'div'" :type="editing ? 'button' : undefined" class="moment" :title="editing ? 'Edit' : undefined" @click="editing && editItem(item)">
                      <time>{{ year(item.date) || '—' }}</time>
                      <i class="mdi" :class="item.icon" aria-hidden="true" />
                      <span><strong>{{ item.title }}</strong>
                        <small v-if="item.where || (pretty(item.date) && pretty(item.date) !== year(item.date))">{{ [pretty(item.date) !== year(item.date) && pretty(item.date), item.where].filter(Boolean).join(' · ') }}</small>
                        <small v-if="item.note" class="why">{{ item.note }}</small>
                      </span>
                    </component>
                  </li>
                </template>
              </ol>
            </section>

            <div class="pf-side">
              <section v-if="editing || person?.note">
                <h3 id="pf-notes">Notes</h3>
                <textarea v-if="editing" v-model="form.note" name="note" rows="4" aria-labelledby="pf-notes" />
                <template v-else>
                  <p class="note" :class="{ whole: wholeNote }">{{ person!.note }}</p>
                  <button v-if="clippedNote || wholeNote" type="button" class="pf-more" @click="wholeNote = !wholeNote">{{ wholeNote ? 'Show less' : 'Read all' }}</button>
                </template>
              </section>
              <section v-if="person && (canEdit || memories.length)" class="pf-mem">
                <h3 id="pf-question">{{ editing ? 'Memories' : question }}</h3>
                <template v-if="writing">
                  <textarea v-model="memory" name="memory" rows="3" aria-labelledby="pf-question" />
                  <div class="row">
                    <button type="button" class="pill dark" :disabled="saving" @click="addMemory">{{ saving ? 'Saving…' : 'Save memory' }}</button>
                    <button type="button" class="pill" @click="writing = false; memory = ''">Cancel</button>
                  </div>
                </template>
                <figure v-for="{ item, index } in shown" :key="index">
                  <template v-if="editing">
                    <textarea v-model="item.text" :name="'memory-' + index" rows="2" aria-label="Memory" />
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
            <div class="pf-family">
              <section v-for="group in groups" :key="group.title" :class="{ bare: !group.rows.length }">
                <h3>{{ group.title }}<button v-if="editing && !group.full" type="button" :aria-label="'Add to ' + group.title.toLowerCase()" :title="'Add to ' + group.title.toLowerCase()"
                  @click="emit('add', { kind: group.kind, anchor: person, x: ($event as MouseEvent).clientX, y: ($event as MouseEvent).clientY })"><i class="mdi mdi-plus" /></button></h3>
                <button v-for="{ who, detail, link } in group.rows" :key="who.id" type="button" class="kin-main" :disabled="editing && !link"
                  :title="editing ? (link ? 'Edit this relationship' : 'Siblings come from shared parents') : undefined" @click="openKin(who, link, $event)">
                  <Avatar :person="who" /><span><strong>{{ name(who) }}</strong><small v-if="detail">{{ detail }}</small></span><i v-if="editing && link" class="mdi mdi-pencil-outline" aria-hidden="true" />
                </button>
              </section>
              <p v-if="!groups.length" class="empty">No family connections recorded yet.</p>
            </div>
          </Teleport>
        </div>

        <div v-if="person" v-show="tab === 'Files'" class="pf-files">
          <Files ref="files" :key="person.id" :person-id="person.id" :can-edit="canEdit" :photo-id="person.photo_id ? String(person.photo_id) : ''" @photo="setPhoto" />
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
