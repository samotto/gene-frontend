<script setup lang="ts">
import { computed, ref, onMounted, watch } from 'vue'
import { isAxiosError } from 'axios'
import { login, logout, type AuthUser } from '../src/api/auth'
import http from '../src/api/http'
import { useDataStore } from '../src/stores/data'
import type { Person } from '../src/types/models'
import { comparePeopleByListName } from '../src/utils/person'
import PersonView from '../src/views/PersonView.vue'
import PersonAttachments from '../src/components/PersonAttachments.vue'
import Avatar from './Avatar.vue'
import Tree from './Tree.vue'
import QuickAdd, { type Quick } from './QuickAdd.vue'
import { useEdits, type Link, type LinkForm } from './edits'
import { name, initials } from './names'
import { testFamily, otherTree } from './mode'
import { resetTestFamily } from './demo/api'

const data = useDataStore()
const state = ref<'loading' | 'login' | 'ready' | 'error'>('loading')
const account = ref<AuthUser>()
const email = ref('')
const password = ref('')
const busy = ref(false)
const message = ref('')
const canEdit = computed(() => ['Owner', 'Admin'].includes(account.value?.role ?? ''))
const tree = ref<InstanceType<typeof Tree>>()
const zoom = ref(80)
const focus = computed(() => data.persons.find(p => p.id === data.selectedPersonId))
const past = ref<string[]>([])
const future = ref<string[]>([])
const panel = ref<'people' | 'folder' | 'account' | null>(null)
const editor = ref(false)
const editingId = ref<string | null>(null)
const person = ref<Person>()
const query = ref('')
const results = computed(() => data.persons
  .filter(p => [p.first_name, p.last_name, p.middle_name, p.nickname].join(' ').toLowerCase().includes(query.value.trim().toLowerCase()))
  .sort(comparePeopleByListName))
const events = computed(() => data.events
  .filter(e => e.pId === person.value?.id || e.oId === person.value?.id)
  .sort((a,b) => (a.date || '').localeCompare(b.date || '')))

// Editing on the tree: Tree.vue reports what was dropped where; this decides what it means.
const edits = useEdits()
const editing = ref(false)
const solo = ref(localStorage.getItem('gene:joshtest:solo') === '1')
watch(solo, on => localStorage.setItem('gene:joshtest:solo', on ? '1' : '0'))
const quick = ref<Quick>()
const note = ref('')
watch(editing, () => { quick.value = undefined; note.value = edits.message.value = '' })
function connect({ kind, from, to, x, y }: { kind: Link, from: Person, to: Person | null, x: number, y: number }) {
  note.value = edits.message.value = ''
  quick.value = { kind, anchor: from, other: to, x, y }
}
async function submitQuick(kind: Link, form: LinkForm) {
  const q = quick.value
  if (q && await edits.apply(kind, q.anchor, q.other, form)) quick.value = undefined
}

// Looking back in time: null means today.
const year = ref<number | null>(null)
const span = computed(() => {
  const years = [...data.persons.flatMap(p => [p.dob, p.dod]), ...data.events.map(e => e.date)]
    .map(date => date && /^\d{4}/.test(date) ? +date.slice(0, 4) : NaN).filter(n => !isNaN(n))
  const max = new Date().getFullYear()
  return { min: Math.min(max - 1, ...years), max }
})
function timeTravel() {
  year.value = year.value === null ? span.value.max : null
  if (year.value !== null) editing.value = false
}
function otherName(id?: string) {
  const other = data.persons.find(p => p.id === id)
  return other ? name(other) : ''
}

function storageKey() {
  return 'gene:joshtest:focus:' + account.value?.id
}

async function load() {
  state.value = 'loading'
  message.value = ''
  try {
    // The API checks the same HttpOnly cookie as Gene, including on hard refresh.
    const [profile] = await Promise.all([http.get<AuthUser>('/users/me'), data.loadAllData()])
    account.value = profile.data
    const saved = sessionStorage.getItem(storageKey())
    const initial = data.persons.find(p => p.id === saved)
      ?? data.persons.find(p => name(p).toLowerCase() === profile.data.name.toLowerCase())
      ?? data.persons[0]
    data.setSelectedPersonId(initial?.id ?? null)
    state.value = 'ready'
  } catch (err) {
    const status = isAxiosError(err) && err.response?.status
    state.value = status === 401 || status === 400 ? 'login' : 'error'
    if (state.value === 'error') {
      message.value = status === 403 ? 'This account doesn’t have family access.' : 'Couldn’t load your tree. Check your connection and try again.'
    }
  }
}
onMounted(load)
async function signIn() {
  busy.value = true
  message.value = ''
  try {
    await login(email.value, password.value)
    password.value = ''
    await load()
    if (!account.value && state.value === 'login') message.value = 'Allow cookies for Gene, then sign in again.'
  } catch (err) {
    message.value = isAxiosError(err) && err.response?.status === 401
      ? 'Check your email and password.' : 'Couldn’t sign in. Please try again.'
  } finally {
    busy.value = false
  }
}
function resetTest() {
  resetTestFamily()
  sessionStorage.removeItem(storageKey())
  window.location.reload()
}
async function signOut() {
  try {
    await logout()
    sessionStorage.removeItem(storageKey())
    window.location.reload()
  } catch {
    message.value = 'Couldn’t sign out. Please try again.'
  }
}

function browse() {
  query.value = ''
  panel.value = 'people'
}
function open(p: Person) {
  person.value = p
  panel.value = 'folder'
}
function edit(p?: Person) {
  panel.value = null
  editingId.value = p?.id ?? null
  editor.value = true
}
function select(p: Person) {
  panel.value = null
  if (p.id === focus.value?.id) return tree.value?.center()
  data.setSelectedPersonId(p.id)
}
let navigating = false
watch(() => data.selectedPersonId, (id, old) => {
  if (!id || state.value !== 'ready') return
  sessionStorage.setItem(storageKey(), id)
  if (old && !navigating) {
    if (data.persons.some(p => p.id === old)) past.value.push(old)
    future.value = []
  }
}, { flush: 'sync' })
function travel(from: string[], to: string[]) {
  const id = from.pop()
  if (!id || !focus.value) return
  to.push(focus.value.id)
  navigating = true
  data.setSelectedPersonId(id)
  navigating = false
}
watch(() => data.persons, list => {
  const valid = (id: string) => list.some(p => p.id === id)
  past.value = past.value.filter(valid)
  future.value = future.value.filter(valid)
})
</script>

<template>
  <v-app>
    <main class="shell">
      <header class="toolbar">
        <div class="brand">
          <svg class="mark" viewBox="0 0 36 36" fill="none" aria-hidden="true">
            <path d="M7 10v3q0 5 5 5h12q5 0 5-5v-3M18 18v9" stroke="currentColor" stroke-width="2.6" />
            <g fill="currentColor"><circle cx="7" cy="8" r="5"/><circle cx="29" cy="8" r="5"/><circle cx="18" cy="28" r="5"/></g>
          </svg>
          Gene<span v-if="testFamily" class="test-chip">Test family</span>
          <svg class="slope" viewBox="0 0 90 60" preserveAspectRatio="none" aria-hidden="true"><path d="M0 0C43 0 41 60 90 60H0Z" /></svg>
        </div>
        <nav v-if="state === 'ready' && account">
          <template v-if="focus">
            <button class="pill" :class="{ lit: solo }" :aria-pressed="solo" aria-label="Solo view" title="Show only this person’s household; list everyone else" @click="solo = !solo">
              <i class="mdi mdi-account-details-outline" aria-hidden="true" /><span>Solo view</span>
            </button>
            <button v-if="canEdit" class="pill" :class="{ lit: editing }" :aria-pressed="editing" :disabled="year !== null" aria-label="Edit tree"
              :title="year !== null ? 'Return to today to edit' : ''" @click="editing = !editing">
              <i class="mdi" :class="editing ? 'mdi-check' : 'mdi-vector-polyline-edit'" aria-hidden="true" /><span>{{ editing ? 'Done' : 'Edit tree' }}</span>
            </button>
            <button class="pill" aria-label="Fit tree" @click="tree?.fit()"><i class="mdi mdi-fit-to-screen-outline" aria-hidden="true" /><span>Fit tree</span></button>
          </template>
          <button class="pill search" aria-label="Search people" @click="browse()">
            <i class="mdi mdi-magnify" /><span>Search people</span><small>{{ data.persons.length }}</small>
          </button>
          <button v-if="canEdit" class="pill accent" aria-label="Add person" @click="edit()"><i class="mdi mdi-plus" /><span>Add person</span></button>
          <button class="pill account" :aria-label="'Account: ' + account.name" :title="account.email" @click="panel = 'account'">
            <i v-if="testFamily" class="mdi mdi-test-tube" /><template v-else>{{ initials(account.name || account.email) }}</template>
          </button>
        </nav>
      </header>
      <div class="workspace">
        <template v-if="state === 'ready' && focus">
          <h1 class="sr-only">Family tree</h1>
          <div v-if="!editing" class="key"><span>Blood</span><i class="mdi mdi-crosshairs-gps" aria-hidden="true" /><span>By marriage</span></div>
          <div v-if="editing" class="editbar">
            <button class="new-card" title="Drag onto a person" @pointerdown.prevent="tree?.startNew($event)">
              <i class="mdi mdi-drag-vertical" aria-hidden="true" /><i class="mdi mdi-account-plus-outline" aria-hidden="true" /> New person
            </button>
            <p v-if="edits.message.value || note" role="alert">{{ edits.message.value || note }}</p>
            <p v-else>Drag a new card onto someone, or pull from a card’s dots: <b>top</b> parent, <b>bottom</b> child, <b>left</b> sibling, <b>heart</b> spouse.</p>
            <button class="pill fit" :disabled="!edits.history.value.length || edits.busy.value" :title="edits.history.value.at(-1)?.label" @click="edits.undo()">
              <i class="mdi mdi-undo" aria-hidden="true" />Undo
            </button>
          </div>
          <Tree ref="tree" :focus="focus" v-model:zoom="zoom" :editing="editing && canEdit" :solo="solo" :year="year" :blocked="edits.blocked"
            @select="select" @open="open" @connect="connect" @reject="note = $event" />
          <footer class="dock">
            <div class="travel">
              <button aria-label="Previous person" title="Previous person" :disabled="!past.length" @click="travel(past, future)"><i class="mdi mdi-arrow-left" /></button>
              <button aria-label="Next person" title="Next person" :disabled="!future.length" @click="travel(future, past)"><i class="mdi mdi-arrow-right" /></button>
            </div>
            <div class="middle">
              <button class="focus-name" @click="open(focus)" aria-live="polite">
                <i class="mdi mdi-folder-open-outline" /> <span>{{ name(focus) }}</span> <i class="mdi mdi-chevron-up" />
              </button>
              <div class="when" :class="{ on: year !== null }">
                <button class="clock" :aria-pressed="year !== null" :title="year === null ? 'See the family as it was in an earlier year' : 'Back to today'" @click="timeTravel()">
                  <i class="mdi" :class="year === null ? 'mdi-history' : 'mdi-close'" aria-hidden="true" /><span v-if="year === null">Go back in time</span>
                </button>
                <template v-if="year !== null">
                  <input v-model.number="year" type="range" :min="span.min" :max="span.max" step="1" aria-label="Year to show" />
                  <output>{{ year }}</output>
                </template>
              </div>
            </div>
            <div class="zoom">
              <button aria-label="Zoom out" :disabled="zoom <= 20" @click="zoom = Math.max(20, zoom - 10)"><i class="mdi mdi-minus" /></button>
              <button class="percentage" aria-label="Reset zoom and center tree" title="Reset and center" @click="zoom = 80; tree?.center()">{{ zoom }}%</button>
              <button aria-label="Zoom in" :disabled="zoom >= 160" @click="zoom = Math.min(160, zoom + 10)"><i class="mdi mdi-plus" /></button>
            </div>
          </footer>
        </template>
        <div v-else class="gate">
          <form v-if="state === 'login'" @submit.prevent="signIn">
            <a :href="otherTree">Looking for the test family?</a>
            <i class="badge mdi mdi-family-tree" />
            <h1>Sign in to Gene</h1>
            <label>Email<input v-model="email" type="email" name="email" autocomplete="username" required /></label>
            <label>Password<input v-model="password" name="password" type="password" autocomplete="current-password" required /></label>
            <p v-if="message" role="alert">{{ message }}</p>
            <button class="pill accent" :disabled="busy">{{ busy ? 'Signing in…' : 'Sign in' }} <i class="mdi mdi-arrow-right" aria-hidden="true" /></button>
          </form>
          <div v-else-if="state === 'error'" role="alert">
            <p>{{ message }}</p>
            <button class="pill dark" @click="load">Try again</button>
            <button class="pill" @click="signOut">Sign out</button>
          </div>
          <div v-else-if="state === 'ready'">
            <h1>No people yet</h1>
            <button v-if="canEdit" class="pill dark" @click="edit()">Add first person</button>
          </div>
          <div v-else role="status"><i class="mdi mdi-loading mdi-spin" /> Opening family tree…</div>
        </div>
      </div>
    </main>

    <v-dialog :model-value="Boolean(panel)" max-width="480" scrollable @update:model-value="panel = null">
      <section class="sheet" v-if="panel">
        <div class="sheet-heading">
          <h2>{{ panel === 'people' ? 'All people' : panel === 'folder' ? 'Person folder' : 'Account' }}</h2>
          <button class="circle" aria-label="Close" @click="panel = null"><i class="mdi mdi-close" /></button>
        </div>
        <template v-if="panel === 'people'">
          <input v-model="query" autofocus class="filter" type="search" aria-label="Search by name" placeholder="Search by name" @keydown.enter="results[0] && select(results[0])" />
          <div class="list">
            <button v-for="p in results" :key="p.id" @click="select(p)">
              <Avatar :person="p" />{{ name(p) }} <i :class="['mdi', p.id === focus?.id ? 'mdi-crosshairs-gps' : 'mdi-arrow-right']" />
            </button>
            <p v-if="!results.length">No matching people.</p>
          </div>
        </template>
        <template v-else-if="panel === 'account' && account">
          <template v-if="testFamily">
            <h3>Test family</h3>
            <p>Everyone here is made up. Changes are kept only in this browser and never reach a real family.</p>
            <button class="pill dark" @click="resetTest"><i class="mdi mdi-restore" /> Reset test family</button>
            <a class="pill" :href="otherTree"><i class="mdi mdi-account-group-outline" /> Open my real family</a>
          </template>
          <template v-else>
            <h3>{{ account.name }}</h3>
            <p>{{ account.email }} · {{ account.role }}</p>
            <p v-if="message" role="alert">{{ message }}</p>
            <button class="pill dark" @click="signOut"><i class="mdi mdi-logout" /> Sign out</button>
            <a class="pill" :href="otherTree"><i class="mdi mdi-test-tube" /> Open the test family</a>
          </template>
        </template>
        <template v-else-if="person">
          <div class="summary">
            <Avatar :person="person" />
            <div><h3>{{ name(person) }}</h3>
              <p v-if="person.nickname">{{ person.nickname }}</p>
              <small v-if="person.dob">Born {{ person.dob }} </small>
              <small v-if="person.dod">Died {{ person.dod }}</small>
            </div>
          </div>
          <div class="actions">
            <button v-if="person.id !== focus?.id" class="pill accent" @click="select(person)"><i class="mdi mdi-crosshairs-gps" /> Center on tree</button>
            <button v-if="canEdit" class="pill dark" @click="edit(person)"><i class="mdi mdi-pencil-outline" />Edit details</button>
          </div>
          <p v-if="person.note" class="note">{{ person.note }}</p>
          <h4>Events</h4>
          <p v-if="!events.length">No events recorded.</p>
          <div v-for="event in events" :key="event.id" class="event">
            <strong>{{ event.type || event.category }}</strong>
            {{ otherName(event.pId === person.id ? event.oId : event.pId) }}
            <small>{{ event.date }}</small>
          </div>
          <PersonAttachments :key="person.id" :person-id="person.id" />
        </template>
      </section>
    </v-dialog>
    <PersonView v-if="canEdit" v-model="editor" :person-id="editingId" />
    <QuickAdd v-if="quick" :key="quick.x + ':' + quick.y" :request="quick" :tools="edits" :busy="edits.busy.value" :error="edits.message.value"
      @submit="submitQuick" @cancel="quick = undefined" />
  </v-app>
</template>
