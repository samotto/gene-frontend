<script setup lang="ts">
import { computed, nextTick, ref, onBeforeUnmount, onMounted, watch } from 'vue'
import { isAxiosError } from 'axios'
import { login, logout, type AuthUser } from '../src/api/auth'
import http from '../src/api/http'
import { useDataStore } from '../src/stores/data'
import type { Person } from '../src/types/models'
import { comparePeopleByListName } from '../src/utils/person'
import Accounts from './Accounts.vue'
import Hq from './Hq.vue'
import StartTree from './StartTree.vue'
import { canAsk } from './asks'
import { canText, enableLinks } from './links'
import Avatar from './Avatar.vue'
import Tree from './Tree.vue'
import QuickAdd, { type Quick } from './QuickAdd.vue'
import PersonPanel from './PersonPanel.vue'
import News from './News.vue'
import { adder, stamp, useAdded, type Group } from './added'
import { allStories, isNew, linkedStory, markRead, type Told } from './stories'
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
const canEdit = computed(() => ['Owner', 'Editor'].includes(account.value?.role ?? '') || (account.value?.role === 'Admin' && !account.value.site_roles))
const managing = ref(false)
const profileOnly = ref(false)
const demoStart = ref(false)
// Gene HQ opens from the Administration screen, or straight from an address ending in #hq.
const hq = ref(location.hash === '#hq')
function closeHq() { hq.value = false; if (location.hash === '#hq') history.replaceState(null, '', location.pathname + location.search) }
const siteAdmin = computed(() => account.value?.role === 'Admin' && account.value.site_roles)
const accountDemo = computed(() => testFamily || !account.value?.site_roles)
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
const solo = ref((() => { try { return localStorage.getItem(storage + ':solo') === '1' } catch { return false } })())
watch(solo, on => { try { localStorage.setItem(storage + ':solo', on ? '1' : '0') } catch { /* only a convenience */ } })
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
  const id = crypto.randomUUID()
  const person: Person = { id, first_name: form.first.trim(), last_name: form.last.trim(), ...stamp(id) }
  if (form.maiden.trim() && form.maiden.trim().toLowerCase() !== form.last.trim().toLowerCase()) person.maiden_name = form.maiden.trim()
  if (form.born) person.dob = form.born
  if (form.died) person.dod = form.died
  try {
    await data.savePerson(person)
    for (const extra of form.events ?? []) {
      const event = crypto.randomUUID()
      await data.saveEvent({ id: event, ...extra, pId: person.id, oId: '', locId: '', note: '', ...stamp(event) })
    }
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

let loadedAt = 0
async function load() {
  state.value = 'loading'
  message.value = ''
  try {
    // The API checks the same HttpOnly cookie as Gene, including on hard refresh.
    const profile = await http.get<AuthUser>('/users/me')
    if (profile.data.role === 'Admin' && profile.data.site_roles) {
      data.persons = []
      managing.value = true
    } else await data.loadAllData()
    account.value = profile.data
    enableLinks(!!profile.data.links_live, profile.data.role)
    adder.value = profile.data.name || ''
    loadedAt = Date.now()
    const saved = sessionStorage.getItem(storageKey())
    const initial = data.persons.find(p => p.id === saved)
      ?? data.persons.find(p => p.id === profile.data.person_id)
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

// ---- What the family has added: a folder tab beside Gene, and a mark on the card of whoever it's about ----
const news = ref(false)
const { fresh: adds, earlier, show: showAdds, hide: hideAdds } = useAdded()
const newsClosing = ref(false)
const library = computed(() => allStories(data.persons))
const unread = computed(() => library.value.filter(isNew))
const count = computed(() => unread.value.length + adds.value.length)
const words = { photos: ['New photo', 'New photos'], papers: ['New document', 'New documents'], events: ['New event', 'New events'], people: ['New', 'New'] }
const marks = computed(() => {
  const all = new Map<string, string[]>()
  const add = (id: string, label: string) => all.set(id, [...(all.get(id) ?? []), label])
  for (const { owner } of unread.value) add(owner.id, 'New story')
  for (const g of adds.value) {
    if (g.kind === 'people') for (const i of g.items) add(i.id, 'New')
    else add(g.person.id, words[g.kind][g.items.length === 1 ? 0 : 1])
  }
  return new Map([...all].map(([id, labels]) => [id, labels.length === 1 ? labels[0] : labels.length + ' new']))
})
function openNews() {
  panel.value = null
  menu.value = false
  managing.value = profileOnly.value = demoStart.value = false
  if (!news.value) showAdds()
  news.value = true
}
function closeNews() {
  if (newsClosing.value) return
  newsClosing.value = true
  window.setTimeout(() => { news.value = newsClosing.value = false; hideAdds() }, matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 240)
}
async function readStory({ story, owner }: Told) {
  panel.value = null
  drawer.value = { id: owner.id, editing: false }
  await nextTick()
  await nextTick()
  folder.value?.readStory(story.id, 'news')
}
// The Gene tab always leads back to the tree, however deep you are.
function toTree() {
  if (folderOpen.value) folder.value?.leave('close')
  if (news.value) closeNews()
}
/** Opens the story a link points to, or the New page if it has since been deleted. */
function followLink() {
  const id = linkedStory()
  if (!id || state.value !== 'ready' || !focus.value) return
  history.replaceState(history.state, '', location.href.split('#')[0])
  if (folderOpen.value) return
  openNews()
  const told = library.value.find(t => t.story.id === id)
  if (told) void readStory(told)
}
watch(state, followLink, { flush: 'post' })
onMounted(() => window.addEventListener('hashchange', followLink))
onBeforeUnmount(() => window.removeEventListener('hashchange', followLink))
// Someone's own Stories tab, to write a new one.
async function writeFor(p: Person) {
  open(p)
  await nextTick()
  await nextTick()
  folder.value?.show('Stories')
}
async function seeAdded(g: Group, person = g.person) {
  g.items.forEach(i => markRead(i.id))
  open(person)
  await nextTick()
  await nextTick()
  if (g.kind === 'photos' || g.kind === 'papers') folder.value?.showFiles()
}
// Coming back to a page left open checks for anything added meanwhile, unless something is being worked on.
async function refresh() {
  if (document.visibilityState !== 'visible' || Date.now() - loadedAt < 5 * 60e3 || state.value !== 'ready') return
  if (drawer.value || news.value || quick.value || relink.value || editing.value || edits.busy.value) return
  loadedAt = Date.now()
  await data.loadAllData().catch(() => {})
}
onMounted(() => document.addEventListener('visibilitychange', refresh))
onBeforeUnmount(() => document.removeEventListener('visibilitychange', refresh))
function readNewest(p: Person) {
  const told = unread.value.find(t => t.owner.id === p.id)
  if (told) return void readStory(told)
  const g = adds.value.find(g => g.items.some(i => i.person.id === p.id))
  if (g) void seeAdded(g, p)
}
const listed = computed(() => texting.value ? results.value.filter(p => canAsk(p) && name(p) !== account.value?.name) : results.value)
/** Picking who to text uses the same list of people. */
const texting = ref<'' | 'all' | 'question'>('')
async function textTo(p: Person, first?: string) {
  const how = first || texting.value !== 'all' ? { first } : { choose: 'all' as const }
  open(p)
  await nextTick()
  await nextTick()
  folder.value?.text(how)
}
/** Choosing who to text starts with the list, not a keyboard over half of it. */
const touch = matchMedia('(pointer: coarse)').matches
function browse(text: typeof texting.value = '') {
  texting.value = text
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
  if (event.key !== 'Escape' || event.isComposing || panel.value || document.querySelector('.viewer, .who-panel')) return
  if (quick.value) quick.value = undefined
  else if (relink.value) relink.value = undefined
  else if (folderOpen.value) folder.value?.escape()
  else if (news.value) closeNews()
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
    <main class="shell" :class="{ 'folder-open': folderOpen, 'news-open': news && !newsClosing }">
      <header class="toolbar">
        <button class="brand" type="button" :disabled="!folderOpen && !news" :title="folderOpen || news ? 'Back to the tree' : undefined" @click="toTree">
          <svg class="mark" viewBox="0 0 48 48" aria-hidden="true">
            <path class="mark-folder" d="M9 5H13C19 5 17 11 24 11H38A7 7 0 0 1 45 18V38A7 7 0 0 1 38 45H10A7 7 0 0 1 3 38V11A6 6 0 0 1 9 5Z" />
            <path class="mark-line" d="M24 25v4M14 33v-4h20v4" />
            <g class="mark-cards"><rect x="17.5" y="16.5" width="13" height="8.5" rx="2.5"/><rect x="7.5" y="32" width="13" height="8.5" rx="2.5"/><rect x="27.5" y="32" width="13" height="8.5" rx="2.5"/></g>
          </svg>
          Gene<span v-if="folderOpen" class="sr-only">, back to the tree</span><span v-if="testFamily" class="test-chip">Test family</span>
          <svg class="slope" viewBox="0 0 90 60" preserveAspectRatio="none" aria-hidden="true"><path d="M0 0C43 0 41 60 90 60H0Z" /></svg>
        </button>
        <div id="folder-tabs" />
        <template v-if="state === 'ready' && focus">
          <button type="button" class="news-tab" :class="{ on: news || count }" :aria-pressed="news" @click="openNews">
            {{ count && !news ? count + ' new' : 'New' }}
            <svg viewBox="0 0 65.95 53.76" preserveAspectRatio="none" aria-hidden="true"><path d="M0 0C34.4 0 40 38.4 65.95 53.76H0Z" /></svg>
          </button>
        </template>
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
            <button v-if="canEdit && canText && focus && !managing && !demoStart" class="pill" aria-label="Text someone" title="Text someone" @click="browse('all')"><i class="mdi mdi-message-outline" aria-hidden="true" /><span class="menu-only">Text someone</span></button>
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
      <div class="workspace" :inert="folderOpen || news">
        <Hq v-if="state === 'ready' && account && hq" :account="account" :demo="testFamily" @close="closeHq" />
        <Accounts v-else-if="state === 'ready' && account && (managing || siteAdmin)" :account="account" :profile="profileOnly" :demo="!profileOnly && accountDemo" @close="managing = false; profileOnly = false" @start="demoStart = true; managing = false" @hq="hq = true" />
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
          <Tree ref="tree" :focus="focus" v-model:zoom="zoom" :editing="editing && canEdit" :solo="solo" :fresh="marks" :as-of="asOf" :blocked="edits.blocked"
            @select="select" @open="open" @fresh="readNewest" @connect="connect" @relink="relink = $event" @reject="note = $event" @full="solo = false" />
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

    <v-dialog :model-value="Boolean(panel)" max-width="480" scrollable class="sheet-dialog" @update:model-value="panel = null">
      <section class="sheet" :class="{ people: panel === 'people' }" v-if="panel">
        <div class="sheet-heading">
          <h2>{{ panel === 'people' ? (texting === 'question' ? 'Who do you want to ask?' : texting ? 'Who do you want to text?' : 'All people') : 'Account' }}</h2>
          <button class="circle" aria-label="Close" @click="panel = null"><i class="mdi mdi-close" /></button>
        </div>
        <template v-if="panel === 'people'">
          <input v-model="query" :autofocus="!texting || !touch" class="filter" type="search" aria-label="Search by name" placeholder="Search by name" @keydown.enter="listed[0] && (texting ? textTo(listed[0]) : select(listed[0]))" />
          <div class="list">
            <button v-for="p in listed" :key="p.id" @click="texting ? textTo(p) : select(p)">
              <Avatar :person="p" /><span>{{ name(p) }}<small v-if="birthName(p, data.persons)"> née {{ birthName(p, data.persons)!.surname }}</small><small v-if="tell(p, data.persons)"> · {{ tell(p, data.persons) }}</small></span> <i :class="['mdi', p.id === focus?.id ? 'mdi-crosshairs-gps' : 'mdi-arrow-right']" />
            </button>
            <p v-if="!listed.length">No matching people.</p>
          </div>
        </template>
        <template v-else-if="panel === 'account' && account">
          <template v-if="testFamily">
            <h3>Test family</h3>
            <p>Everyone here is made up. Changes are kept only in this browser and never reach a real family.</p>
            <button class="pill" @click="panel = null; demoStart = true">Try Start Family Tree</button>
            <button class="pill dark" @click="resetTest"><i class="mdi mdi-restore" /> Reset test family</button>
          </template>
          <template v-else>
            <h3>{{ account.name }}</h3>
            <button v-if="accountDemo && !testFamily" class="pill" @click="panel = null; demoStart = true">Try Start Family Tree</button>
            <button class="pill" @click="panel = null; profileOnly = true; managing = true"><i class="mdi mdi-account-edit-outline" /> Profile and password</button>
            <p>{{ account.email }} · {{ account.role }}</p>
            <p v-if="message" role="alert">{{ message }}</p>
            <button class="pill dark" @click="signOut"><i class="mdi mdi-logout" /> Sign out</button>
            <a class="pill" :href="otherTree"><i class="mdi mdi-test-tube" /> Open the test family</a>
          </template>
        </template>
      </section>
    </v-dialog>
    <News v-if="news" :closing="newsClosing" :inert="folderOpen" :library="library" :unread="unread" :fresh="adds" :earlier="earlier" @see="seeAdded" :me="account?.name" :start="focus" :can-edit="canEdit" @read="readStory" @write="writeFor" @ask="(p, first) => p ? textTo(p, first) : browse('question')" @close="closeNews" />
    <PersonPanel :contributor="account?.role === 'Contributor'" v-if="drawer" ref="folder" :queue="unread[0]" @turn="readStory" :closing="closing" :me="account?.name" :id="drawer.id" :start-editing="drawer.editing" :focus-id="focus?.id" :can-edit="canEdit" :tools="edits"
      @close="closeFolder" @gone="drawer = null" @open="open" @center="center" @created="created"
      @add="quick = { ...$event, other: null }" />
    <LinkEditor v-if="relink" :key="relink.a.id + relink.b.id + relink.x" :request="relink" :tools="edits" @close="relink = undefined" />
    <QuickAdd v-if="quick" :key="quick.x + ':' + quick.y" :request="quick" :tools="edits" :busy="edits.busy.value" :error="edits.message.value"
      @submit="submitQuick" @create="createLone" @cancel="quick = undefined" />
    <div v-if="tip.text" class="photo-note" :class="{ above: tip.above }" :style="{ left: tip.x + 'px', top: tip.y + 'px' }" role="tooltip"><p>{{ tip.text }}</p></div>
  </v-app>
</template>
