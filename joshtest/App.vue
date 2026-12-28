<script setup lang="ts">
import { computed, ref, onBeforeUnmount, onMounted, watch } from 'vue'
import { isAxiosError } from 'axios'
import { login, logout, type AuthUser } from '../src/api/auth'
import http from '../src/api/http'
import { useDataStore } from '../src/stores/data'
import type { Person } from '../src/types/models'
import { comparePeopleByListName } from '../src/utils/person'
import Accounts from './Accounts.vue'
import StartTree from './StartTree.vue'
import Avatar from './Avatar.vue'
import Tree from './Tree.vue'
import QuickAdd, { type Quick } from './QuickAdd.vue'
import PersonPanel from './PersonPanel.vue'
import LinkEditor, { type Relink } from './LinkEditor.vue'
import { useEdits, type Link, type LinkForm } from './edits'
import { name, initials, tell, birthName } from './names'
import { testFamily, otherTree, storage } from './mode'
import { resetTestFamily } from './demo/api'
import { tip } from './hover'
import { lifeDates, lifetime, monthLabel } from './timeline'

const data = useDataStore()
const state = ref<'loading' | 'login' | 'ready' | 'error'>('loading')
const account = ref<AuthUser>()
const email = ref('')
const password = ref('')
const busy = ref(false)
const message = ref('')
const canEdit = computed(() => ['Owner', 'Editor', 'Admin'].includes(account.value?.role ?? ''))
const managing = ref(false)
const profileOnly = ref(false)
const demoStart = ref(false)
const siteAdmin = computed(() => account.value?.role === 'Admin' && !focus.value)
const accountDemo = computed(() => testFamily || (account.value?.role === 'Admin' && !!focus.value))
const tree = ref<InstanceType<typeof Tree>>()
const zoom = ref(80)
const focus = computed(() => data.persons.find(p => p.id === data.selectedPersonId))
const past = ref<string[]>([])
const future = ref<string[]>([])
const panel = ref<'people' | 'account' | null>(null)
const drawer = ref<{ id: string | null, editing: boolean } | null>(null)
const folder = ref<InstanceType<typeof PersonPanel>>()
const relink = ref<Relink>()
const query = ref('')
const results = computed(() => data.persons
  .filter(p => [p.first_name, p.last_name, p.middle_name, p.nickname, birthName(p, data.persons)?.surname].join(' ').toLowerCase().includes(query.value.trim().toLowerCase()))
  .sort(comparePeopleByListName))
// Editing on the tree: Tree.vue reports what was dropped where; this decides what it means.
const edits = useEdits()
const editing = ref(false)
const solo = ref(localStorage.getItem(storage + ':solo') === '1')
watch(solo, on => localStorage.setItem(storage + ':solo', on ? '1' : '0'))
const quick = ref<Quick>()
const menu = ref(false)
const note = ref('')
watch(editing, () => { quick.value = undefined; note.value = edits.message.value = '' })
function connect({ kind, from, to, x, y }: { kind: Link, from: Person, to: Person | null, x: number, y: number }) {
  note.value = edits.message.value = ''
  quick.value = { kind, anchor: from, other: to, x, y }
}
async function submitQuick(kind: Link, anchor: Person, other: Person | null, form: LinkForm) {
  if (quick.value && await edits.apply(kind, anchor, other, form)) quick.value = undefined
}
// The Add person button: the same form, with the relative left open to choose.
function addPerson() {
  if (!focus.value) return edit()
  panel.value = null
  note.value = edits.message.value = ''
  quick.value = { kind: 'child', anchor: focus.value, other: null, x: window.innerWidth / 2, y: 70, pick: true }
}
// Someone added without a relative lands in the Not connected list; open their folder so they aren't lost.
async function createLone(form: LinkForm) {
  const person: Person = { id: crypto.randomUUID(), first_name: form.first.trim(), last_name: form.last.trim() }
  if (form.maiden.trim() && form.maiden.trim().toLowerCase() !== form.last.trim().toLowerCase()) person.maiden_name = form.maiden.trim()
  if (form.born) person.dob = form.born
  if (form.died) person.dod = form.died
  try {
    await data.savePerson(person)
    for (const extra of form.events ?? []) await data.saveEvent({ id: crypto.randomUUID(), type: extra.type, date: extra.date, pId: person.id, oId: '', locId: '', note: '' })
    quick.value = undefined
    drawer.value = { id: person.id, editing: false }
  } catch { edits.message.value = 'Couldn’t save that person. Check your connection and try again.' }
}

const asOf = ref<number | null>(null)
const span = computed(() => lifetime(focus.value && lifeDates(data.persons, data.events).get(focus.value.id)))
watch([() => focus.value?.id, span], () => {
  if (asOf.value !== null) asOf.value = span.value?.max ?? null
})
function timeTravel() {
  asOf.value = asOf.value === null ? span.value?.max ?? null : null
  if (asOf.value !== null) editing.value = false
}
function storageKey() {
  return storage + ':focus:' + account.value?.id
}

async function load() {
  state.value = 'loading'
  message.value = ''
  try {
    // The API checks the same HttpOnly cookie as Gene, including on hard refresh.
    const profile = await http.get<AuthUser>('/users/me')
    if (profile.data.role === 'Admin') {
      try { await data.loadAllData() }
      catch (err) {
        if (!isAxiosError(err) || err.response?.status !== 403) throw err
        data.persons = []
        managing.value = true
      }
    } else await data.loadAllData()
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
      ? 'Check your email and password.' : isAxiosError(err) && err.response?.status === 403 ? 'Finish setting up your account. Use Forgot password to request a secure link.' : 'Couldn’t sign in. Please try again.'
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
  panel.value = null
  drawer.value = { id: p.id, editing: false }
}
function edit(p?: Person) {
  panel.value = null
  drawer.value = { id: p?.id ?? null, editing: true }
}
// Closing plays the opening backwards, so the folder stays drawn until that has finished.
const closing = ref(false)
const folderOpen = computed(() => Boolean(drawer.value) && !closing.value)
let closeTimer = 0
function closeFolder() {
  if (closing.value) return
  closing.value = true
  closeTimer = window.setTimeout(() => { drawer.value = null }, matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 240)
}
watch(drawer, () => { clearTimeout(closeTimer); closing.value = false }, { flush: 'sync' })
// Escape works wherever the focus is, and closes only the topmost thing.
function escape(event: KeyboardEvent) {
  if (event.key !== 'Escape' || event.isComposing || panel.value || document.querySelector('.viewer')) return
  if (quick.value) quick.value = undefined
  else if (relink.value) relink.value = undefined
  else if (folderOpen.value) folder.value?.escape()
  else return
  event.stopPropagation()
}
onMounted(() => window.addEventListener('keydown', escape, true))
onBeforeUnmount(() => window.removeEventListener('keydown', escape, true))
function center(p: Person) {
  if (p.id !== focus.value?.id) data.setSelectedPersonId(p.id)
}
function created(p: Person) {
  data.setSelectedPersonId(p.id)
  drawer.value = { id: p.id, editing: false }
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
    <main class="shell" :class="{ 'folder-open': folderOpen }">
      <header class="toolbar">
        <button class="brand" type="button" :disabled="!folderOpen" :title="folderOpen ? 'Back to the tree' : undefined" @click="folder?.leave('close')">
          <svg class="mark" viewBox="0 0 36 36" fill="none" aria-hidden="true">
            <path d="M7 10v3q0 5 5 5h12q5 0 5-5v-3M18 18v9" stroke="currentColor" stroke-width="2.6" />
            <g fill="currentColor"><circle cx="7" cy="8" r="5"/><circle cx="29" cy="8" r="5"/><circle cx="18" cy="28" r="5"/></g>
          </svg>
          Gene<span v-if="folderOpen" class="sr-only">, back to the tree</span><span v-if="testFamily" class="test-chip">Test family</span>
          <svg class="slope" viewBox="0 0 90 60" preserveAspectRatio="none" aria-hidden="true"><path d="M0 0C43 0 41 60 90 60H0Z" /></svg>
        </button>
        <div id="folder-tabs" />
        <nav v-if="state === 'ready' && account">
          <template v-if="focus && !managing && !demoStart">
            <div class="travel">
              <button aria-label="Previous person" title="Previous person" :disabled="!past.length" @click="travel(past, future)"><i class="mdi mdi-arrow-left" /></button>
              <button aria-label="Next person" title="Next person" :disabled="!future.length" @click="travel(future, past)"><i class="mdi mdi-arrow-right" /></button>
            </div>
            <button class="pill focus-name" :title="'Open ' + name(focus) + '’s folder'" @click="open(focus)" aria-live="polite">
              <i class="mdi mdi-folder-open-outline" /><b>{{ name(focus) }}</b>
            </button>
          </template>
          <span class="spacer" />
          <div class="more" :class="{ open: menu }" @click="menu = false">
            <template v-if="focus && !managing && !demoStart">
              <div class="timeline" @click.stop>
                <div v-if="asOf !== null && span" class="timebar">
                  <input v-model.number="asOf" type="range" :min="span.min" :max="span.max" step="1"
                    aria-label="Family tree month" :aria-valuetext="monthLabel(asOf)" :title="monthLabel(span.min) + ' – ' + monthLabel(span.max)" />
                  <output>{{ monthLabel(asOf) }}</output>
                </div>
                <button class="pill" :class="{ lit: asOf !== null }" :aria-pressed="asOf !== null" aria-label="Timeline"
                  :disabled="!span" :title="span ? 'Show or hide lifetime timeline' : 'A valid birth date is needed for the timeline'" @click="timeTravel()">
                  <i class="mdi mdi-history" aria-hidden="true" />
                </button>
              </div>
              <div class="zoom" @click.stop>
                <button aria-label="Zoom out" :disabled="zoom <= 15" @click="tree?.zoomBy(-10)"><i class="mdi mdi-minus" /></button>
                <button class="percentage" aria-label="Reset zoom and center tree" title="Reset and center" @click="tree?.resetZoom()">{{ Math.round(zoom) }}%</button>
                <button aria-label="Zoom in" :disabled="zoom >= 200" @click="tree?.zoomBy(10)"><i class="mdi mdi-plus" /></button>
              </div>
              <div class="view-switch" :class="{ solo }" role="group" aria-label="Tree view">
                <button :aria-pressed="solo" title="Show the household and list other relatives" @click="solo = true">Solo</button>
                <button :aria-pressed="!solo" title="Show the complete tree" @click="solo = false">Complete</button>
              </div>
              <button v-if="canEdit" class="pill" :class="{ lit: editing }" :aria-pressed="editing" :disabled="asOf !== null" aria-label="Edit tree"
                :title="asOf !== null ? 'Close the timeline to edit' : ''" @click="editing = !editing">
                <i class="mdi" :class="editing ? 'mdi-check' : 'mdi-vector-polyline-edit'" aria-hidden="true" /><span>{{ editing ? 'Done' : 'Edit tree' }}</span>
              </button>
            </template>
            <button v-if="account.role === 'Owner' || account.role === 'Admin'" class="pill account" :aria-label="account.role === 'Admin' ? 'Administration' : 'Manage family users'" :title="account.role === 'Admin' ? 'Administration' : 'Manage family users'" @click="profileOnly = false; managing = !managing; demoStart = false">
              <i class="mdi" :class="account.role === 'Admin' ? 'mdi-shield-account-outline' : 'mdi-account-group-outline'" /><span class="menu-only">{{ account.role === 'Admin' ? 'Administration' : 'Manage family users' }}</span>
            </button>
            <button v-if="canEdit && focus && !managing && !demoStart" class="pill accent" aria-label="Add person" title="Add a person" @click="addPerson()"><i class="mdi mdi-account-plus-outline" aria-hidden="true" /><span class="menu-only">Add person</span></button>
            <button class="pill account" :aria-label="'Account: ' + account.name" :title="account.email" @click="panel = 'account'">
              <i v-if="testFamily" class="mdi mdi-test-tube" /><template v-else>{{ initials(account.name || account.email) }}</template><span class="menu-only">Account</span>
            </button>
          </div>
          <button class="pill search" aria-label="Search people" title="Search people" @click="browse()">
            <i class="mdi mdi-magnify" /><small>{{ data.persons.length }}</small>
          </button>
          <button class="pill menu-toggle" :class="{ lit: menu }" aria-label="More" :aria-expanded="menu" @click="menu = !menu"><i class="mdi mdi-dots-horizontal" /></button>
        </nav>
      </header>
      <div class="workspace" :inert="folderOpen">
        <Accounts v-if="state === 'ready' && account && (managing || siteAdmin)" :account="account" :profile="profileOnly" :demo="!profileOnly && accountDemo" @close="managing = false; profileOnly = false" @start="demoStart = true; managing = false" />
        <StartTree v-else-if="state === 'ready' && (demoStart || (!focus && account?.role === 'Owner'))" :demo="demoStart" @done="demoStart ? demoStart = false : load()" />
        <template v-else-if="state === 'ready' && focus">
          <h1 class="sr-only">Family tree</h1>
          <div v-if="editing" class="editbar">
            <button class="new-card" title="Drag onto a person" @pointerdown.prevent="tree?.startNew($event)">
              <i class="mdi mdi-drag-vertical" aria-hidden="true" /><i class="mdi mdi-account-plus-outline" aria-hidden="true" /> New person
            </button>
            <p v-if="edits.message.value || note" role="alert">{{ edits.message.value || note }}</p>
            <p v-else>Drag a new card onto someone, or pull from a card’s dots: <b>top</b> parent, <b>bottom</b> child, <b>left</b> sibling, <b>heart</b> spouse. Click a line or a year to change it.</p>
            <button class="pill fit" :disabled="!edits.history.value.length || edits.busy.value" :title="edits.history.value.at(-1)?.label" @click="edits.undo()">
              <i class="mdi mdi-undo" aria-hidden="true" />Undo
            </button>
          </div>
          <Tree ref="tree" :focus="focus" v-model:zoom="zoom" :editing="editing && canEdit" :solo="solo" :as-of="asOf" :blocked="edits.blocked"
            @select="select" @open="open" @connect="connect" @relink="relink = $event" @reject="note = $event" @full="solo = false" />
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
            <a href="?signup">Create an account</a>
            <a href="?forgot">Forgot password?</a>
          </form>
          <div v-else-if="state === 'error'" role="alert">
            <p>{{ message }}</p>
            <button class="pill dark" @click="load">Try again</button>
            <button class="pill" @click="signOut">Sign out</button>
          </div>
          <div v-else-if="state === 'ready'">
            <h1>No people yet</h1>
            <button v-if="canEdit && account?.role !== 'Editor'" class="pill dark" @click="edit()">Add first person</button>
          </div>
          <div v-else role="status"><i class="mdi mdi-loading mdi-spin" /> Opening family tree…</div>
        </div>
      </div>
    </main>

    <v-dialog :model-value="Boolean(panel)" max-width="480" scrollable @update:model-value="panel = null">
      <section class="sheet" v-if="panel">
        <div class="sheet-heading">
          <h2>{{ panel === 'people' ? 'All people' : 'Account' }}</h2>
          <button class="circle" aria-label="Close" @click="panel = null"><i class="mdi mdi-close" /></button>
        </div>
        <template v-if="panel === 'people'">
          <input v-model="query" autofocus class="filter" type="search" aria-label="Search by name" placeholder="Search by name" @keydown.enter="results[0] && select(results[0])" />
          <div class="list">
            <button v-for="p in results" :key="p.id" @click="select(p)">
              <Avatar :person="p" /><span>{{ name(p) }}<small v-if="birthName(p, data.persons)"> née {{ birthName(p, data.persons)!.surname }}</small><small v-if="tell(p, data.persons)"> · {{ tell(p, data.persons) }}</small></span> <i :class="['mdi', p.id === focus?.id ? 'mdi-crosshairs-gps' : 'mdi-arrow-right']" />
            </button>
            <p v-if="!results.length">No matching people.</p>
          </div>
        </template>
        <template v-else-if="panel === 'account' && account">
          <template v-if="testFamily">
            <h3>Test family</h3>
            <p>Everyone here is made up. Changes are kept only in this browser and never reach a real family.</p>
            <button class="pill" @click="panel = null; demoStart = true">Try Start Family Tree</button>
            <button class="pill dark" @click="resetTest"><i class="mdi mdi-restore" /> Reset test family</button>
            <a class="pill" :href="otherTree"><i class="mdi mdi-account-group-outline" /> Open my real family</a>
          </template>
          <template v-else>
            <h3>{{ account.name }}</h3>
            <button v-if="accountDemo" class="pill" @click="panel = null; demoStart = true">Try Start Family Tree</button>
            <button class="pill" @click="panel = null; profileOnly = true; managing = true"><i class="mdi mdi-account-edit-outline" /> Profile and password</button>
            <p>{{ account.email }} · {{ account.role }}</p>
            <p v-if="message" role="alert">{{ message }}</p>
            <button class="pill dark" @click="signOut"><i class="mdi mdi-logout" /> Sign out</button>
            <a class="pill" :href="otherTree"><i class="mdi mdi-test-tube" /> Open the test family</a>
          </template>
        </template>
      </section>
    </v-dialog>
    <PersonPanel v-if="drawer" ref="folder" :closing="closing" :me="account?.name" :id="drawer.id" :start-editing="drawer.editing" :focus-id="focus?.id" :can-edit="canEdit" :tools="edits"
      @close="closeFolder" @gone="drawer = null" @open="open" @center="center" @created="created"
      @add="quick = { ...$event, other: null }" />
    <LinkEditor v-if="relink" :key="relink.a.id + relink.b.id + relink.x" :request="relink" :tools="edits" @close="relink = undefined" />
    <QuickAdd v-if="quick" :key="quick.x + ':' + quick.y" :request="quick" :tools="edits" :busy="edits.busy.value" :error="edits.message.value"
      @submit="submitQuick" @create="createLone" @cancel="quick = undefined" />
    <div v-if="tip.text" class="photo-note" :class="{ above: tip.above }" :style="{ left: tip.x + 'px', top: tip.y + 'px' }" role="tooltip"><p>{{ tip.text }}</p></div>
  </v-app>
</template>
