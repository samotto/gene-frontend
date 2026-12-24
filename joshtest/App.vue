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
import { name, initials } from './names'
import type { Folder } from './tree'

const data = useDataStore()
const state = ref<'loading' | 'login' | 'ready' | 'error'>('loading')
const account = ref<AuthUser>()
const email = ref('')
const password = ref('')
const busy = ref(false)
const message = ref('')
const canEdit = computed(() => ['Owner', 'Admin'].includes(account.value?.role ?? ''))
const tree = ref<InstanceType<typeof Tree>>()
const zoom = ref(100)
const extended = ref(true)
const focus = computed(() => data.persons.find(p => p.id === data.selectedPersonId))
const past = ref<string[]>([])
const future = ref<string[]>([])
const panel = ref<'people' | 'folder' | 'account' | null>(null)
const editor = ref(false)
const editing = ref<string | null>(null)
const person = ref<Person>()
const group = ref<Folder>()
const query = ref('')
const results = computed(() => (group.value?.people || data.persons)
  .filter(p => [p.first_name, p.last_name, p.middle_name, p.nickname].join(' ').toLowerCase().includes(query.value.trim().toLowerCase()))
  .sort(comparePeopleByListName))
const events = computed(() => data.events
  .filter(e => e.pId === person.value?.id || e.oId === person.value?.id)
  .sort((a,b) => (a.date || '').localeCompare(b.date || '')))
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
async function signOut() {
  try {
    await logout()
    sessionStorage.removeItem(storageKey())
    window.location.reload()
  } catch {
    message.value = 'Couldn’t sign out. Please try again.'
  }
}

function browse(folder?: Folder) {
  group.value = folder
  query.value = ''
  panel.value = 'people'
}
function open(p: Person) {
  person.value = p
  panel.value = 'folder'
}
function edit(p?: Person) {
  panel.value = null
  editing.value = p?.id ?? null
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
          Gene
          <svg class="slope" viewBox="0 0 90 60" preserveAspectRatio="none" aria-hidden="true"><path d="M0 0C43 0 41 60 90 60H0Z" /></svg>
        </div>
        <nav v-if="state === 'ready' && account">
          <button class="pill search" aria-label="Search people" @click="browse()">
            <i class="mdi mdi-magnify" /><span>Search people</span><small>{{ data.persons.length }}</small>
          </button>
          <button v-if="canEdit" class="pill lime" aria-label="Add person" @click="edit()"><i class="mdi mdi-plus" /><span>Add person</span></button>
          <button class="pill account" :aria-label="'Account: ' + account.name" :title="account.email" @click="panel = 'account'">
            {{ initials(account.name || account.email) }}
          </button>
        </nav>
      </header>
      <div class="workspace">
        <template v-if="state === 'ready' && focus">
          <div class="topline">
            <h1>Family tree</h1>
            <div class="segment" aria-label="Relatives shown">
              <button :aria-pressed="!extended" @click="extended = false">Direct</button>
              <button :aria-pressed="extended" @click="extended = true">Extended</button>
            </div>
          </div>
          <Tree ref="tree" :focus="focus" :zoom="zoom" :extended="extended" @select="select" @open="open" @browse="browse" />
          <footer class="dock">
            <div class="travel">
              <button aria-label="Previous person" title="Previous person" :disabled="!past.length" @click="travel(past, future)"><i class="mdi mdi-arrow-left" /></button>
              <button aria-label="Next person" title="Next person" :disabled="!future.length" @click="travel(future, past)"><i class="mdi mdi-arrow-right" /></button>
            </div>
            <button class="focus-name" @click="open(focus)" aria-live="polite">
              <i class="mdi mdi-folder-open-outline" /> <span>{{ name(focus) }}</span> <i class="mdi mdi-chevron-up" />
            </button>
            <div class="zoom">
              <button aria-label="Zoom out" :disabled="zoom <= 60" @click="zoom -= 10"><i class="mdi mdi-minus" /></button>
              <button class="percentage" aria-label="Reset zoom and center tree" title="Reset and center" @click="zoom = 100; tree?.center()">{{ zoom }}%</button>
              <button aria-label="Zoom in" :disabled="zoom >= 150" @click="zoom += 10"><i class="mdi mdi-plus" /></button>
            </div>
          </footer>
        </template>
        <div v-else class="gate">
          <form v-if="state === 'login'" @submit.prevent="signIn">
            <i class="badge mdi mdi-family-tree" />
            <h1>Sign in to Gene</h1>
            <label>Email<input v-model="email" type="email" name="email" autocomplete="username" required /></label>
            <label>Password<input v-model="password" name="password" type="password" autocomplete="current-password" required /></label>
            <p v-if="message" role="alert">{{ message }}</p>
            <button class="pill lime" :disabled="busy">{{ busy ? 'Signing in…' : 'Sign in' }} <i class="mdi mdi-arrow-right" aria-hidden="true" /></button>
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
          <h2>{{ panel === 'people' ? group?.label || 'All people' : panel === 'folder' ? 'Person folder' : 'Account' }}</h2>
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
          <h3>{{ account.name }}</h3>
          <p>{{ account.email }} · {{ account.role }}</p>
          <p v-if="message" role="alert">{{ message }}</p>
          <button class="pill dark" @click="signOut"><i class="mdi mdi-logout" /> Sign out</button>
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
            <button v-if="person.id !== focus?.id" class="pill lime" @click="select(person)"><i class="mdi mdi-crosshairs-gps" /> Center on tree</button>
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
    <PersonView v-if="canEdit" v-model="editor" :person-id="editing" />
  </v-app>
</template>
