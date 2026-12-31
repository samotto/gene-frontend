<script setup lang="ts">
import { computed, nextTick, onMounted, ref } from 'vue'
import { isAxiosError } from 'axios'
import type { AuthUser } from '../src/api/auth'
import { hqApi, type HqChange, type HqItem, type HqKind, type HqPerson } from './hq'

const props = defineProps<{ account: AuthUser, demo: boolean }>()
const emit = defineEmits<{ close: [] }>()
const me = { id: props.account.id, name: props.account.name }
let api = hqApi(props.demo, [me, { id: -1, name: 'Site admin' }])
// True while the API has no HQ yet: the list is then kept in this browser so the page can be tried.
const local = ref(false)

// HQ is one list. Every item carries one of three tags, and a tag can be tapped to see only those.
const KINDS: Record<HqKind, { one: string, many: string, add: string, none: string }> = {
  task: { one: 'Task', many: 'Tasks', add: 'Add a task', none: 'No tasks yet. Add the first one above.' },
  feature: { one: 'Feature', many: 'Features', add: 'Add a feature', none: 'No features yet. Add the first one above.' },
  question: { one: 'Question', many: 'Questions', add: 'Ask a question', none: 'No questions yet. Ask the first one above.' },
}
const ORDER: HqKind[] = ['task', 'feature', 'question']
const items = ref<HqItem[]>([])
const people = ref<HqPerson[]>([])
const state = ref<'loading' | 'ready' | 'off' | 'error'>('loading')
const tag = ref<HqKind | null>(null)
const sort = ref<'added' | 'tag'>('added')
const openId = ref<string | null>(null)
const filter = ref<number | null>(null)
const draft = ref('')
const addKind = ref<HqKind>('task')
const editing = ref<string | null>(null)
const words = ref('')
const answer = ref('')
const toast = ref<{ text: string, undo?: () => void }>()
let toastTimer = 0

const feature = computed(() => items.value.find(i => i.id === openId.value && i.kind === 'feature'))
const inside = (id: string) => items.value.filter(i => i.feature_id === id && i.kind !== 'feature')
const shown = (i: HqItem) => filter.value === null || i.who === filter.value
const byMade = (a: HqItem, b: HqItem) => a.create_time.localeCompare(b.create_time)
const byDone = (a: HqItem, b: HqItem) => (b.done_time ?? '').localeCompare(a.done_time ?? '')
const byTag = (a: HqItem, b: HqItem) => ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind) || byMade(a, b)
const scope = computed(() => feature.value ? inside(feature.value.id) : items.value.filter(i => tag.value === null || i.kind === tag.value))
const open = computed(() => scope.value.filter(i => !i.done && shown(i)).sort(sort.value === 'tag' ? byTag : byMade))
const done = computed(() => scope.value.filter(i => i.done && shown(i)).sort(byDone))
const groups = computed(() => feature.value
  ? ([['Tasks', open.value.filter(i => i.kind === 'task')], ['Questions', open.value.filter(i => i.kind === 'question')]] as const).filter(g => g[1].length)
  : open.value.length ? [['', open.value] as const] : [])
const sections = computed(() => [...(feature.value ? [['', [feature.value], true] as const] : []), ...groups.value.map(g => [g[0], g[1], false] as const)])
const counts = computed(() => Object.fromEntries((['task', 'feature', 'question'] as const).map(k => [k, items.value.filter(i => i.kind === k && !i.done).length])))
const features = computed(() => items.value.filter(i => i.kind === 'feature').sort(byMade))
const nameOf = (id: number | null) => people.value.find(p => p.id === id)?.name.split(' ')[0] ?? 'Anyone'
const progress = (id: string) => { const all = inside(id); return { all: all.length, done: all.filter(i => i.done).length } }
const empty = computed(() => {
  if (feature.value) return scope.value.length ? (filter.value !== null ? 'Nothing open for ' + nameOf(filter.value) + ' here.' : 'Everything in this feature is done.') : 'Add this feature’s first task or question above.'
  if (filter.value !== null && scope.value.some(i => !i.done)) return 'Nothing for ' + nameOf(filter.value) + ' right now.'
  return scope.value.length ? 'Everything here is checked off.' : tag.value ? KINDS[tag.value].none : 'Nothing here yet. Add the first thing above.'
})
const kind = computed<HqKind>(() => feature.value && addKind.value === 'feature' ? 'task' : addKind.value)
const placeholder = computed(() => feature.value ? (kind.value === 'question' ? 'Ask a question about this feature' : 'Add a task to this feature') : KINDS[kind.value].add)

function say(text: string, undo?: () => void) {
  toast.value = { text, undo }
  clearTimeout(toastTimer)
  toastTimer = window.setTimeout(() => toast.value = undefined, undo ? 7000 : 3000)
}
const failed = () => say('That didn’t save. Check your connection and try again.')
async function load() {
  try {
    const got = await api.list()
    items.value = got.items; people.value = got.people; state.value = 'ready'
  } catch (err) {
    const status = isAxiosError(err) ? err.response?.status : 0
    if (status === 404 && !local.value) {
      // The API has no HQ routes until its next release. Nothing is sent anywhere in the meantime.
      local.value = true
      api = hqApi(true, [me, { id: -1, name: 'Sam' }])
      return load()
    }
    state.value = status === 403 ? 'off' : 'error'
  }
}
onMounted(load)
async function change(item: HqItem, fields: HqChange) {
  const before = { ...item }
  Object.assign(item, fields)
  try { Object.assign(item, await api.change(item.id, fields)) } catch { Object.assign(item, before); failed() }
}
function check(item: HqItem) {
  const was = item.done
  void change(item, { done: !was })
  say(was ? 'Moved back to the list.' : item.kind === 'question' ? 'Marked as answered.' : 'Checked off.', () => void change(item, { done: was }))
}
function nextWho(item: HqItem) {
  const order = [null, ...people.value.map(p => p.id)]
  void change(item, { who: order[(order.indexOf(item.who) + 1) % order.length] })
}
async function add() {
  const text = draft.value.trim()
  if (!text || state.value !== 'ready') return
  draft.value = ''
  try { items.value.push(await api.add({ id: crypto.randomUUID(), kind: kind.value, text, who: filter.value, feature_id: feature.value?.id ?? null })) }
  catch { draft.value = text; failed() }
}
async function edit(item: HqItem, toAnswer = false) {
  editing.value = item.id; words.value = item.text; answer.value = item.answer
  await nextTick()
  const box = document.getElementById(toAnswer ? 'hq-answer' : 'hq-words') as HTMLTextAreaElement | null
  box?.focus(); box?.setSelectionRange(box.value.length, box.value.length)
}
async function save(item: HqItem) {
  const text = words.value.trim()
  if (!text) return say('Write something, or press Delete.')
  const fields: HqChange = {}
  if (text !== item.text) fields.text = text
  let checked = false
  if (item.kind === 'question') {
    const a = answer.value.trim()
    if (a !== item.answer) fields.answer = a
    if (a && !item.answer && !item.done) { fields.done = true; checked = true }
  }
  editing.value = null
  if (Object.keys(fields).length) await change(item, fields)
  if (checked) say('Answer saved and checked off.', () => void change(item, { done: false }))
}
async function remove(item: HqItem) {
  editing.value = null
  const linked = item.kind === 'feature' ? inside(item.id) : []
  try { await api.remove(item.id) } catch { return failed() }
  items.value = items.value.filter(i => i.id !== item.id)
  linked.forEach(i => i.feature_id = null)
  if (openId.value === item.id) openId.value = null
  say(linked.length ? `Deleted. Its ${linked.length} items were kept.` : 'Deleted.', async () => {
    try {
      const { id, kind, text, answer, who, feature_id, done } = item
      items.value.push(await api.add({ id, kind, text, answer, who, feature_id, done }))
      for (const i of linked) await change(i, { feature_id: id })
    } catch { failed() }
  })
}
// Showing one tag also sets what the add box makes, so the new item appears in the list being looked at.
function go(kind: HqKind | null) { tag.value = kind; if (kind) addKind.value = kind; openId.value = null; editing.value = null }
</script>
<template>
  <section class="hq">
    <header><h1>Gene HQ</h1><button class="pill" @click="emit('close')">Back</button></header>
    <p v-if="demo" class="hq-note">Preview only · This list stays in this browser</p>
    <p v-else-if="local" class="hq-note">Not shared yet · For now this list is kept on this device only</p>
    <div class="hq-card">
      <p v-if="state === 'loading'" class="hq-note">Opening the list…</p>
      <p v-else-if="state === 'off'" class="hq-note">HQ is for site Admin accounts. Sign in with one to open it.</p>
      <p v-else-if="state === 'error'" class="hq-note">The list couldn’t be reached. <button class="hq-link" @click="load">Try again</button></p>
      <template v-else>
        <template v-if="feature">
          <button class="hq-back" @click="openId = null; editing = null">‹ Whole list</button>
          <div class="hq-prog"><i><b :style="{ width: (progress(feature.id).all ? Math.round(100 * progress(feature.id).done / progress(feature.id).all) : 0) + '%' }" /></i>
            {{ progress(feature.id).all ? progress(feature.id).done + ' of ' + progress(feature.id).all + ' done' : 'Nothing in it yet' }}</div>
        </template>

        <form class="hq-add" @submit.prevent="add">
          <select :value="kind" aria-label="Tag for the new item" @change="addKind = ($event.target as HTMLSelectElement).value as HqKind"><option v-for="k in ORDER.filter(k => !feature || k !== 'feature')" :key="k" :value="k">{{ KINDS[k].one }}</option></select>
          <input v-model="draft" :placeholder="placeholder" aria-label="What to add" enterkeyhint="done" autocomplete="off">
          <button type="submit">Add</button>
        </form>
        <div v-if="!feature" class="hq-filter tags" role="group" aria-label="Which tag to show">
          <button :aria-pressed="tag === null" @click="go(null)">All <b>{{ counts.task + counts.feature + counts.question }}</b></button>
          <button v-for="k in ORDER" :key="k" :class="k" :aria-pressed="tag === k" @click="go(k)">{{ KINDS[k].many }} <b>{{ counts[k] }}</b></button>
        </div>
        <div class="hq-filter" role="group" aria-label="Whose to show">
          <button :aria-pressed="filter === null" @click="filter = null">Everything</button>
          <button v-for="p in people" :key="p.id" :aria-pressed="filter === p.id" @click="filter = p.id">{{ p.name.split(' ')[0] }}</button>
          <button v-if="!feature && tag === null" class="hq-sort" :aria-label="'Sorted by ' + (sort === 'tag' ? 'tag' : 'when added') + '. Tap to change.'" @click="sort = sort === 'tag' ? 'added' : 'tag'">Sort: {{ sort === 'tag' ? 'by tag' : 'oldest first' }}</button>
        </div>
        <!-- One row shape for everything: the open feature itself (drawn above the add box), then the lists. -->
        <div v-for="[title, rows, big] in sections" :key="title + big" class="hq-sec" :class="{ big }">
          <h3 v-if="title">{{ title }}</h3>
          <div class="hq-list">
            <div v-for="item in rows" :key="item.id" class="hq-row" :class="{ done: item.done, big }">
              <button class="hq-check" role="checkbox" :aria-checked="item.done" :aria-label="(item.done ? 'Not done: ' : 'Done: ') + item.text" @click="check(item)"><span>{{ item.done ? '✓' : '' }}</span></button>
              <div v-if="editing === item.id" class="hq-g">
                <textarea id="hq-words" v-model="words" aria-label="Change the words" @keydown.enter.exact.prevent="save(item)" @keydown.esc="editing = null" />
                <label v-if="item.kind === 'question'">Answer<textarea id="hq-answer" v-model="answer" placeholder="Write the answer here" /></label>
                <div class="hq-under">
                  <button class="hq-btn go" @click="save(item)">Save</button>
                  <button class="hq-btn" @click="editing = null">Cancel</button>
                  <button class="hq-btn del" @click="remove(item)">Delete</button>
                </div>
              </div>
              <div v-else class="hq-g">
                <button class="hq-words" @click="item.kind === 'feature' && !big ? (openId = item.id, editing = null) : edit(item, item.kind === 'question' && !item.answer)">{{ item.text }}</button>
                <p v-if="item.kind === 'question' && item.answer" class="hq-answer">{{ item.answer }}</p>
                <div class="hq-under">
                  <button v-if="!big" class="hq-tag" :class="item.kind" :aria-label="'Tag: ' + KINDS[item.kind].one + '. Tap to see only these.'" @click="go(item.kind)">{{ KINDS[item.kind].one }}</button>
                  <button class="hq-chip" :class="{ mine: item.who !== null }" :aria-label="'Whose it is: ' + nameOf(item.who) + '. Tap to change.'" @click="nextWho(item)">{{ nameOf(item.who) }}</button>
                  <template v-if="item.kind === 'feature' && !big">
                    <button class="hq-chip open" @click="openId = item.id; editing = null">Open ›</button>
                    <span v-if="progress(item.id).all" class="hq-count">{{ progress(item.id).done }} of {{ progress(item.id).all }} done</span>
                  </template>
                  <select v-else-if="item.kind !== 'feature' && !feature && features.length" class="hq-chip" :class="{ set: item.feature_id }" aria-label="Which feature this belongs to"
                    :value="item.feature_id ?? ''" @change="change(item, { feature_id: ($event.target as HTMLSelectElement).value || null })">
                    <option value="">No feature</option>
                    <option v-for="f in features" :key="f.id" :value="f.id">{{ f.text.length > 28 ? f.text.slice(0, 27) + '…' : f.text }}</option>
                  </select>
                  <button class="hq-chip quiet" @click="edit(item, item.kind === 'question' && !item.answer)">{{ item.kind === 'question' && !item.answer ? 'Answer' : 'Change' }}</button>
                </div>
              </div>
            </div>
          </div>
        </div>
        <p v-if="!groups.length" class="hq-empty">{{ empty }}</p>
        <details v-if="done.length">
          <summary>Done <span>{{ done.length }}</span></summary>
          <div class="hq-list">
            <div v-for="item in done" :key="item.id" class="hq-row done">
              <button class="hq-check" role="checkbox" aria-checked="true" :aria-label="'Not done: ' + item.text" @click="check(item)"><span>✓</span></button>
              <div class="hq-g">
                <button class="hq-words" @click="item.kind === 'feature' ? (openId = item.id) : check(item)">{{ item.text }}</button>
                <p v-if="item.answer" class="hq-answer">{{ item.answer }}</p>
                <div class="hq-under"><span class="hq-tag" :class="item.kind">{{ KINDS[item.kind].one }}</span><button class="hq-chip quiet del" @click="remove(item)">Delete</button></div>
              </div>
            </div>
          </div>
        </details>
      </template>
    </div>
    <div v-if="toast" class="hq-toast" :class="{ plain: !toast.undo }" role="status">{{ toast.text }}<button v-if="toast.undo" @click="toast.undo(); toast = undefined">Undo</button></div>
  </section>
</template>
<style scoped>
.hq { flex:1; overflow:auto; padding:clamp(8px,3vw,40px); font-size:18px; line-height:1.4; }
.hq > * { max-width:680px; margin-inline:auto; }
header { display:flex; align-items:center; justify-content:space-between; gap:12px; margin-bottom:14px; }
h1 { font-size:clamp(26px,6vw,34px); letter-spacing:-.045em; }
h2 { font-size:clamp(26px,7vw,32px); font-weight:620; letter-spacing:-.04em; line-height:1.06; }
h3 { font-size:18px; font-weight:620; padding:4px 4px 0; }
button, select, input, textarea { font:inherit; color:inherit; }
.hq-note { color:var(--muted); font-size:15px; margin-bottom:10px; }
.hq-link { text-decoration:underline; }
.hq-lede { color:var(--muted); font-size:16px; margin-top:6px; }
.hq-card { background:var(--white); border-radius:6px 26px 26px 26px; padding:22px 14px 20px; display:flex; flex-direction:column; gap:16px; }
/* The card is a column, so the open feature can sit above the add box while sharing the rows' markup. */
.hq-card > * { order:5; }
.hq-card > .hq-back, .hq-card > .hq-head, .hq-card > .hq-note { order:0; }
.hq-card > .hq-sec.big { order:1; }
.hq-card > .hq-prog { order:2; }
.hq-card > .hq-add { order:2; }
.hq-card > .hq-filter { order:4; }
.hq-card > .hq-filter.tags { order:3; }
.hq-card > details { order:6; }
.hq-sec { display:flex; flex-direction:column; gap:8px; }
.hq-back { align-self:flex-start; min-height:44px; padding:0 16px 0 12px; border-radius:22px; background:#efefe9; font-weight:600; font-size:16px; }
.hq-prog { display:flex; align-items:center; gap:10px; font-size:15px; color:var(--muted); }
.hq-prog i { flex:1; height:10px; border-radius:5px; background:#efefe9; overflow:hidden; }
.hq-prog b { display:block; height:100%; background:var(--blue); border-radius:5px; }
.hq-add { display:flex; gap:8px; }
.hq-add input { flex:1; min-width:0; height:56px; padding:0 16px; border:1.5px solid #8d908a; border-radius:28px; background:white; }
.hq-add button { flex:none; height:56px; padding:0 24px; border-radius:28px; background:var(--blue); color:white; font-weight:600; }
.hq-add select { flex:none; height:56px; max-width:112px; border-radius:28px; background:#efefe9; padding:0 4px 0 12px; font-weight:600; font-size:15px; }
.hq-filter { display:flex; gap:6px; flex-wrap:wrap; }
.hq-filter button { min-height:44px; padding:0 16px; border-radius:22px; background:#efefe9; font-weight:600; font-size:16px; }
.hq-filter button[aria-pressed=true] { background:var(--ink); color:white; }
.hq-filter b { font:500 13px 'Red Hat Mono Variable', monospace; opacity:.7; margin-left:3px; }
.hq-filter .hq-sort { margin-left:auto; background:none; color:var(--muted); text-decoration:underline; text-underline-offset:3px; padding:0 6px; font-size:15px; }
/* The three tags, in the same colours wherever they show. */
.hq-tag { min-height:36px; height:36px; display:inline-flex; align-items:center; padding:0 12px; border-radius:6px 18px 18px 18px; font-weight:650; font-size:13.5px; letter-spacing:.01em; white-space:nowrap; }
.hq-tag.task, .hq-filter.tags .task[aria-pressed=true] { background:var(--ink); color:white; }
.hq-tag.feature, .hq-filter.tags .feature[aria-pressed=true] { background:var(--blue); color:white; }
.hq-tag.question, .hq-filter.tags .question[aria-pressed=true] { background:#f3d27a; color:#3d2c00; }
.hq-list { display:flex; flex-direction:column; gap:8px; }
.hq-row { display:flex; align-items:flex-start; gap:6px; background:#efefe9; border-radius:6px 18px 18px 18px; padding:8px 10px 10px 6px; }
.hq-row.big { background:var(--paper); }
.hq-row.big .hq-words { font-size:24px; font-weight:620; letter-spacing:-.03em; line-height:1.15; }
.hq-check { flex:none; width:48px; height:48px; display:grid; place-items:center; }
.hq-check span { width:30px; height:30px; border-radius:50%; border:2.5px solid var(--ink); background:white; display:grid; place-items:center; color:white; font-size:18px; font-weight:700; line-height:1; }
.hq-check[aria-checked=true] span { background:var(--blue); border-color:var(--blue); }
.hq-g { flex:1; min-width:0; display:flex; flex-direction:column; gap:6px; padding-top:9px; }
.hq-g label { display:flex; flex-direction:column; gap:4px; font-weight:600; font-size:15px; }
.hq-words { width:100%; text-align:left; font-weight:560; line-height:1.3; overflow-wrap:anywhere; white-space:pre-wrap; }
.hq-row.done .hq-words { color:var(--muted); text-decoration:line-through; font-weight:400; }
.hq-answer { background:var(--white); border-left:3px solid var(--blue); border-radius:0 12px 12px 0; padding:8px 12px; font-size:16px; white-space:pre-wrap; overflow-wrap:anywhere; }
.hq-under { display:flex; flex-wrap:wrap; gap:6px; align-items:center; }
.hq-chip { min-height:36px; height:36px; max-width:178px; padding:0 13px; border-radius:18px; background:var(--white); font-weight:600; font-size:14.5px; white-space:nowrap; }
.hq-chip.mine { box-shadow:inset 0 0 0 1.5px var(--ink); }
.hq-chip.open { box-shadow:inset 0 0 0 1.5px var(--blue); color:var(--blue); }
.hq-chip.set { background:var(--paper); }
.hq-chip.quiet { background:none; color:var(--muted); text-decoration:underline; text-underline-offset:3px; padding:0 8px; }
.hq-chip.del, .hq-btn.del { color:#a3210f; }
.hq-count { font:500 13px 'Red Hat Mono Variable', monospace; color:var(--muted); padding:0 4px; }
textarea { width:100%; min-height:84px; padding:10px 12px; border:1.5px solid var(--blue); border-radius:14px; background:white; line-height:1.35; resize:vertical; font-weight:400; font-size:18px; }
.hq-btn { min-height:46px; padding:0 20px; border-radius:23px; background:var(--white); font-weight:600; font-size:16px; }
.hq-btn.go { background:var(--blue); color:white; }
.hq-empty { color:var(--muted); font-size:16px; padding:14px 6px; text-align:center; }
summary { cursor:pointer; min-height:48px; display:flex; align-items:center; gap:8px; font-weight:620; padding:0 4px; }
summary span { font:500 13px 'Red Hat Mono Variable', monospace; color:var(--muted); }
.hq-toast { position:fixed; left:50%; translate:-50% 0; bottom:16px; z-index:30; width:max-content; max-width:calc(100vw - 20px); display:flex; align-items:center; gap:12px; background:var(--ink); color:white; padding:8px 8px 8px 18px; border-radius:28px; font-size:16px; box-shadow:0 0 0 1px #4a4c48; }
.hq-toast.plain { padding:14px 18px; }
.hq-toast button { min-height:42px; padding:0 18px; border-radius:21px; background:white; color:var(--ink); font-weight:600; }
@media (max-width:520px) {
  .hq-filter { gap:5px; }
  .hq-filter button { min-height:40px; padding:0 11px; font-size:15px; }
  .hq-card { gap:12px; }
  .hq-filter.tags { gap:4px; }
  .hq-filter.tags button { padding:0 9px; }
}
:is(button, input, select, textarea, summary):focus-visible { outline:3px solid #5984ec; outline-offset:2px; }
</style>
