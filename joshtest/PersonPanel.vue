<script setup lang="ts">
import { computed, onBeforeUnmount, reactive, ref, watch } from 'vue'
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
const adds: [Link, string][] = [['parent', 'Parent'], ['sibling', 'Sibling'], ['spouse', 'Partner'], ['child', 'Child']]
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
    { title: 'Parents', rows: parents.map(({ slot, who }) => row(who, (slot === 'dadId' ? 'Father' : 'Mother') + adopted(who, p), { kind: 'parent', a: who, b: p, x: 0, y: 0 })) },
    { title: 'Partners', rows: partners.map(who => {
      const { wed, split } = props.tools.marriageOf(p, who)
      return row(who, ['Married' + (year(wed?.date) ? ' ' + year(wed?.date) : ''), split && 'divorced' + (year(split.date) ? ' ' + year(split.date) : '')].filter(Boolean).join(' · '),
        { kind: 'marriage', a: p, b: who, x: 0, y: 0 })
    }) },
    { title: 'Siblings', rows: siblings.map(who => row(who, parents.every(({ slot, who: parent }) => who[slot] === parent.id) ? '' : 'Half-sibling')) },
    { title: 'Children', rows: children.map(who => row(who, (year(who.dob) ? 'b. ' + year(who.dob) : '') + adopted(p, who), { kind: 'parent', a: p, b: who, x: 0, y: 0 })) },
  ].filter(group => group.rows.length)
})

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

// ---- The folder: tabs, the sentence about this person, and memories ----
const tabs = ['Details', 'Timeline', 'Files'] as const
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
type Bit = string | Person
const listed = (groups: Bit[][]) => groups.flatMap((bits, i) => [...(i ? [i === groups.length - 1 ? ' and ' : ', '] : []), ...bits])
const counts = ['', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine']
/** One sentence built from the links already recorded. Names in it open that person. */
const story = computed<Bit[]>(() => {
  const p = person.value
  if (!p) return []
  const parents = SLOTS.map(slot => find(p[slot])).filter((q): q is Person => !!q)
  const kids = data.persons.filter(c => c.dadId === p.id || c.momId === p.id).sort((a, b) => (a.dob || '9').localeCompare(b.dob || '9'))
  const weds = props.tools.spouses(p).map(who => ({ who, date: props.tools.marriageOf(p, who).wed?.date })).sort((a, b) => (a.date || '9').localeCompare(b.date || '9'))
  const clauses: Bit[][] = []
  if (weds.length) clauses.push(['married ', ...listed(weds.map(w => [w.who, ...(year(w.date) ? [' in ' + year(w.date)] : [])]))])
  if (kids.length) clauses.push([`${living.value ? 'has' : 'had'} ${counts[kids.length] ?? kids.length} ${kids.length > 1 ? 'children' : 'child'}`, ...(kids.length < 7 ? [': ', ...listed(kids.map(k => [k]))] : [])])
  const child = listed(parents.map(q => [q]))
  if (!clauses.length) return parents.length ? [`${first(p)} ${living.value ? 'is' : 'was'} the child of `, ...child, '.'] : []
  return [first(p), ...(parents.length ? [', child of ', ...child, ','] : []), ' ', ...listed(clauses), '.']
})

// Memories are kept on the person as an extra field. A save sends the whole person, so nothing else is lost.
interface Memory { text: string, by?: string, date?: string }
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
  const next: Person = { ...p, memories: list }
  if (!list.length) delete next.memories
  return attempt(() => data.savePerson(next))
}
async function addMemory() {
  const text = memory.value.trim()
  if (!text) return void (writing.value = false)
  const entry: Memory = { text, date: new Date().toISOString().slice(0, 10) }
  if (props.me) entry.by = props.me
  if (await saveMemories([...memories.value, entry])) { memory.value = ''; writing.value = false }
}
const removeMemory = (index: number) => saveMemories(memories.value.filter((_, i) => i !== index))
/** With almost nothing recorded, the page shrinks and more of the tree shows through the folder. */
const thin = computed(() => family.value.reduce((n, group) => n + group.rows.length, 0) + timeline.value.length + memories.value.length + (person.value?.note ? 1 : 0) <= 3)
watch(() => props.id, () => { tab.value = 'Details'; writing.value = false; memory.value = '' })

// ---- Editing ----
const editing = ref(false)
const saving = ref(false)
const problem = ref('')
const sure = ref(false)
const form = reactive({ first_name: '', middle_name: '', last_name: '', maiden_name: '', nickname: '', dob: '', dod: '', pic: '', note: '' })
const fields = Object.keys(form) as (keyof typeof form)[]
let filled = ''
function begin() {
  for (const key of fields) form[key] = (person.value?.[key] as string | undefined) ?? ''
  // With none recorded, show the one read from their parents so it can be seen and corrected.
  filled = ''
  const p = person.value, parent = p && (find(p.dadId) ?? find(p.momId))
  if (p && !form.maiden_name && parent) form.maiden_name = filled = born.value?.surname ?? parent.last_name ?? ''
  problem.value = ''
  sure.value = false
  draft.value = null
  editing.value = true
}
watch(() => [props.id, props.startEditing], () => { editing.value = false; if (!props.id || props.startEditing) begin() }, { immediate: true })
const okDate = (date: string) => !date || /^\d{4}(-\d{2}(-\d{2})?)?$/.test(date)
async function attempt(action: () => Promise<unknown>) {
  saving.value = true
  problem.value = ''
  try { await action(); return true } catch { problem.value = 'Couldn’t save. Check your connection and try again.'; return false } finally { saving.value = false }
}
async function save() {
  if (!okDate(form.dob) || !okDate(form.dod)) return void (problem.value = 'Dates need to be a year or YYYY-MM-DD.')
  if (!form.first_name.trim() && !form.last_name.trim() && !form.nickname.trim()) return void (problem.value = 'Add at least a name.')
  const next: Person = { ...(person.value ?? { id: crypto.randomUUID() }), ...form }
  // An untouched autofill, or one that matches the last name, isn't written to the record.
  const maiden = form.maiden_name.trim()
  if (!maiden || maiden === filled || maiden.toLowerCase() === form.last_name.trim().toLowerCase()) { if (!person.value?.maiden_name || !maiden) delete next.maiden_name }
  if (!await attempt(() => data.savePerson(next))) return
  if (!props.id) emit('created', next)
  else editing.value = false
}
// Profile photo: a small copy goes into the person's files, and the record points at it.
const files = ref<InstanceType<typeof Files>>()
const photoPicker = ref<HTMLInputElement>()
async function setPhoto(id: string) {
  const p = person.value
  if (!p) return
  const next: Person = { ...p }
  if (id) next.photo_id = id; else delete next.photo_id
  await attempt(() => data.savePerson(next))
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
function cancel() { if (props.id) editing.value = false; else emit('close') }

const types = ['Adopted By', 'Baptism', 'Birth', 'Citizenship', 'Confirmation', 'Death', 'Marriage', 'Divorce', 'Employment', 'Enlist', 'Funeral', 'Graduation', 'Move', 'Retirement']
const draft = ref<Event | null>(null)
const others = computed(() => [...data.persons].filter(p => p.id !== props.id).sort((a, b) => name(a).localeCompare(name(b))))
function editEvent(e?: Event | null) {
  draft.value = e ? { ...e } : { id: '', type: 'Birth', date: '', pId: props.id!, oId: '', locId: '', note: '' }
}
async function saveEvent() {
  const e = draft.value
  if (!e || !okDate(e.date ?? '')) return void (problem.value = 'Dates need to be a year or YYYY-MM-DD.')
  if (await attempt(() => data.saveEvent({ ...e, id: e.id || crypto.randomUUID() }))) draft.value = null
}
async function removeEvent(e: Event) { await attempt(() => data.deleteEvent(e.id)) }
</script>

<template>
  <div class="drawer-scrim pf-scrim" @pointerdown.self="emit('close')">
    <section class="pf" :class="{ thin: thin && person && !editing, editing: editing || !person }" :aria-label="person ? name(person) : 'New person'" @keydown.esc="emit('close')">
      <div class="pf-glass" aria-hidden="true" />
      <div class="pf-tabs" role="group" aria-label="Sections">
        <template v-if="person && !editing">
          <button v-for="item in tabs" :key="item" type="button" :class="{ on: tab === item }" :aria-pressed="tab === item" @click="tab = item">{{ item }}<svg viewBox="0 0 65.95 53.76" preserveAspectRatio="none" aria-hidden="true"><path d="M0 0C34.4 0 40 38.4 65.95 53.76H0Z" /></svg></button>
        </template>
        <span v-else class="on">{{ person ? 'Editing' : 'New person' }}<svg viewBox="0 0 65.95 53.76" preserveAspectRatio="none" aria-hidden="true"><path d="M0 0C34.4 0 40 38.4 65.95 53.76H0Z" /></svg></span>
      </div>
      <div class="pf-act">
        <button v-if="person && !editing && canEdit" type="button" class="pill dark" @click="begin"><i class="mdi mdi-pencil-outline" /><span>Edit</span></button>
        <button type="button" class="circle close" aria-label="Close" @click="emit('close')"><i class="mdi mdi-close" /></button>
      </div>
      <div class="pf-in">
    <aside class="drawer">

      <!-- Reading -->
      <template v-if="person && !editing">
        <div v-show="tab === 'Details'">
        <header class="hero">
          <div>
            <h2 :class="{ long: name(person).split(/\s/).some(word => word.length > 10) }">{{ name(person) }}</h2>
            <p class="life">{{ life }}</p>
            <p v-if="born || (person.nickname && person.first_name)" class="aka">
              <span v-if="born">née {{ born.surname }}</span>{{ born && person.nickname && person.first_name ? ' · ' : '' }}<template v-if="person.nickname && person.first_name">“{{ person.nickname }}”</template>
            </p>
          </div>
          <div class="portrait pol">
            <Avatar :person="person" />
            <p>{{ year(person.dob) }}</p>
            <template v-if="canEdit">
              <button type="button" class="circle camera" :aria-label="person.photo_id ? 'Change profile photo' : 'Add profile photo'" :title="person.photo_id ? 'Change profile photo' : 'Add profile photo'" :disabled="saving" :aria-expanded="choosing" @click="choosePhoto"><i class="mdi" :class="saving ? 'mdi-loading mdi-spin' : 'mdi-camera-outline'" /></button>
              <div v-if="choosing" class="photo-menu" role="dialog" aria-label="Profile photo">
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
              </div>
              <input ref="photoPicker" class="files-input" type="file" :accept="ACCEPT.replace(',application/pdf', '')" @change="pickPhoto" />
            </template>
          </div>
        </header>
        <div v-if="person.id !== focusId" class="actions">
          <button type="button" class="pill accent" @click="emit('center', person)"><i class="mdi mdi-crosshairs-gps" /> Center on tree</button>
        </div>
        <p v-if="problem" role="alert">{{ problem }}</p>

        <div v-if="story.length || person.note || canEdit || memories.length" class="pf-two">
          <div v-if="story.length || person.note">
            <h3>What we know</h3>
            <p v-if="story.length" class="pf-story"><template v-for="(bit, index) in story" :key="index"><button v-if="typeof bit !== 'string'" type="button" @click="emit('open', bit)">{{ first(bit) }}</button><template v-else>{{ bit }}</template></template></p>
            <p v-if="person.note" class="note">{{ person.note }}</p>
          </div>
          <div v-if="canEdit || memories.length" class="pf-mem">
            <h3 id="pf-question">{{ question }}</h3>
            <figure v-for="(item, index) in memories" :key="index">
              <blockquote>{{ item.text }}</blockquote>
              <figcaption v-if="item.by">{{ item.by }}</figcaption>
            </figure>
            <template v-if="canEdit">
              <template v-if="writing">
                <textarea v-model="memory" name="memory" rows="4" aria-labelledby="pf-question" />
                <div class="row">
                  <button type="button" class="pill" @click="writing = false">Cancel</button>
                  <button type="button" class="pill dark" :disabled="saving" @click="addMemory">{{ saving ? 'Saving…' : 'Save memory' }}</button>
                </div>
              </template>
              <button v-else type="button" class="pill dark" @click="writing = true"><i class="mdi mdi-plus" /> {{ memories.length ? 'Add another' : 'Add a memory' }}</button>
            </template>
          </div>
        </div>

        <Teleport defer to="#pf-rail" :disabled="!wide">
        <div class="pf-family">
        <section v-for="group in family" :key="group.title">
          <h3>{{ group.title }}</h3>
          <div v-for="{ who, detail, link } in group.rows" :key="who.id" class="kin">
            <button class="kin-main" @click="emit('open', who)">
              <Avatar :person="who" /><span><strong>{{ name(who) }}</strong><small v-if="detail">{{ detail }}</small></span>
            </button>
            <button v-if="canEdit && link" class="circle" :aria-label="'Edit relationship with ' + name(who)" title="Edit this relationship"
              @click="emit('relink', { ...link, x: ($event as MouseEvent).clientX, y: ($event as MouseEvent).clientY })"><i class="mdi mdi-link-variant" /></button>
          </div>
        </section>
        <p v-if="!family.length" class="empty">No family connections recorded yet{{ canEdit ? '. Add one to place them on the tree.' : '.' }}</p>
        <div v-if="canEdit" class="add-kin">
          <span>Add</span>
          <button v-for="[kind, label] in adds" :key="kind" class="pill" @click="emit('add', { kind, anchor: person, x: ($event as MouseEvent).clientX, y: ($event as MouseEvent).clientY })">
            <i class="mdi mdi-plus" />{{ label }}
          </button>
        </div>

        </div>
        </Teleport>
        </div>

        <section v-show="tab === 'Timeline'" class="pf-timeline">
          <p class="pf-title">Timeline</p>
          <p v-if="!timeline.length" class="empty">No dates or events recorded.</p>
          <ol class="timeline">
            <li v-for="item in timeline" :key="item.key">
              <time>{{ year(item.date) || '—' }}</time>
              <i class="mdi" :class="item.icon" aria-hidden="true" />
              <div><strong>{{ item.title }}</strong>
                <small v-if="pretty(item.date) && pretty(item.date) !== year(item.date)">{{ pretty(item.date) }}</small>
                <small v-if="item.where">{{ item.where }}</small>
                <p v-if="item.note">{{ item.note }}</p>
              </div>
            </li>
          </ol>
        </section>
        <div v-show="tab === 'Files'">
        <Files ref="files" :key="person.id" :person-id="person.id" :can-edit="canEdit" :photo-id="person.photo_id ? String(person.photo_id) : ''" @photo="setPhoto" />
        </div>
      </template>

      <!-- Editing -->
      <form v-else class="edit" @submit.prevent="save">
        <h2>{{ person ? 'Edit ' + name(person) : 'New person' }}</h2>
        <div class="pair">
          <label>First name<input v-model="form.first_name" name="first_name" autocomplete="off" /></label>
          <label>Middle name<input v-model="form.middle_name" name="middle_name" autocomplete="off" /></label>
        </div>
        <div class="pair">
          <label>Last name<input v-model="form.last_name" name="last_name" autocomplete="off" /></label>
          <label>Maiden name<input v-model="form.maiden_name" name="maiden_name" autocomplete="off" /></label>
        </div>
        <label>Nickname<input v-model="form.nickname" name="nickname" autocomplete="off" /></label>
        <div class="pair">
          <label>Born<input v-model="form.dob" name="dob" placeholder="YYYY-MM-DD" :aria-invalid="!okDate(form.dob)" /></label>
          <label>Died<input v-model="form.dod" name="dod" placeholder="YYYY-MM-DD" :aria-invalid="!okDate(form.dod)" /></label>
        </div>
        <label>Photo link<input v-model="form.pic" name="pic" placeholder="https://…" /></label>
        <label>Notes<textarea v-model="form.note" name="note" rows="4" /></label>

        <template v-if="person">
          <h3>Events</h3>
          <div v-for="item in timeline.filter(i => i.event)" :key="item.key" class="kin">
            <button type="button" class="kin-main" @click="editEvent(item.event)">
              <i class="mdi" :class="item.icon" /><span><strong>{{ item.title }}</strong><small>{{ pretty(item.date) || 'No date' }}</small></span>
            </button>
            <button type="button" class="circle" :aria-label="'Delete ' + item.title" title="Delete event" @click="removeEvent(item.event!)"><i class="mdi mdi-trash-can-outline" /></button>
          </div>
          <div v-if="draft" class="event-form">
            <div class="pair">
              <label>Type<select v-model="draft.type" name="type"><option v-for="type in types" :key="type">{{ type }}</option></select></label>
              <label>Date<input v-model="draft.date" name="event-date" placeholder="YYYY-MM-DD" :aria-invalid="!okDate(draft.date ?? '')" /></label>
            </div>
            <label>With<select v-model="draft.oId" name="oId"><option value="">Nobody else</option><option v-for="p in others" :key="p.id" :value="p.id">{{ option(p, data.persons) }}</option></select></label>
            <label v-if="data.locations.length">Place<select v-model="draft.locId" name="locId"><option value="">Not recorded</option>
              <option v-for="l in data.locations" :key="l.id" :value="l.id">{{ [l.name, l.city].filter(Boolean).join(', ') }}</option></select></label>
            <label>Note<input v-model="draft.note" name="event-note" /></label>
            <div class="row">
              <button type="button" class="pill" @click="draft = null">Cancel</button>
              <button type="button" class="pill dark" :disabled="saving" @click="saveEvent">{{ draft.id ? 'Save event' : 'Add event' }}</button>
            </div>
          </div>
          <button v-else type="button" class="pill add-event" @click="editEvent()"><i class="mdi mdi-plus" /> Add event</button>
        </template>

        <template v-if="person && memories.length">
          <h3>Memories</h3>
          <div v-for="(item, index) in memories" :key="index" class="kin">
            <div class="kin-main"><i class="mdi mdi-format-quote-open" /><span><strong>{{ item.text }}</strong><small v-if="item.by">{{ item.by }}</small></span></div>
            <button type="button" class="circle" aria-label="Delete this memory" title="Delete memory" :disabled="saving" @click="removeMemory(index)"><i class="mdi mdi-trash-can-outline" /></button>
          </div>
        </template>

        <p v-if="problem" role="alert">{{ problem }}</p>
        <footer>
          <template v-if="person">
            <button v-if="!sure" type="button" class="pill danger" @click="sure = true"><i class="mdi mdi-trash-can-outline" /> Delete person</button>
            <button v-else type="button" class="pill danger sure" :disabled="saving" @click="remove">Yes, delete {{ name(person) }}</button>
          </template>
          <span class="spacer" />
          <button type="button" class="pill" @click="cancel">Cancel</button>
          <button class="pill accent" :disabled="saving">{{ saving ? 'Saving…' : person ? 'Save' : 'Add person' }}</button>
        </footer>
      </form>
    </aside>
        <nav v-show="person && !editing" id="pf-rail" class="pf-rail" aria-label="Family" />
      </div>
    </section>
  </div>
</template>
