<script setup lang="ts">
import { computed, markRaw, onMounted, onUnmounted, reactive, ref, watch, nextTick } from 'vue'
import type { Person } from '../src/types/models'
import { useDataStore } from '../src/stores/data'
import { layout, type Folder } from './tree'
import type { Link } from './edits'
import { name, years, ageIn, dates } from './names'
import Avatar from './Avatar.vue'
import { lifeDates, visibleAt } from './timeline'

const props = defineProps<{ focus: Person, editing?: boolean, solo?: boolean, fresh?: Map<string, string>, asOf?: number | null, blocked?: (kind: Link, from: Person, to: Person | null) => string }>()
const zoom = defineModel<number>('zoom', { required: true })
const emit = defineEmits<{ select: [person: Person], open: [person: Person], fresh: [person: Person], full: [],
  connect: [link: { kind: Link, from: Person, to: Person | null, x: number, y: number }], reject: [reason: string],
  relink: [link: { kind: 'marriage' | 'parent', a: Person, b: Person, x: number, y: number }] }>()
const data = useDataStore()
const viewport = ref<HTMLElement>()
const width = ref(1280)
const height = ref(720)
const observer = new ResizeObserver(([entry]) => {
  width.value = entry.contentRect.width
  height.value = entry.contentRect.height
})
// Two fingers zoom the tree itself rather than the whole page, around the point between them.
let pinch: { spread: number, zoom: number } | null = null
const spread = (t: TouchList) => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY)
function touch(event: TouchEvent) {
  if (event.touches.length !== 2) return void (pinch = pinned = null)
  const middle = within((event.touches[0].clientX + event.touches[1].clientX) / 2, (event.touches[0].clientY + event.touches[1].clientY) / 2)
  if (event.type === 'touchstart' || !pinch) {
    const el = viewport.value!, s = scale.value
    pinch = { spread: spread(event.touches), zoom: zoom.value }
    pinned = { tx: (el.scrollLeft + middle.x) / s - halfAt(s), ty: (el.scrollTop + middle.y) / s - originAt(s) }
    return
  }
  event.preventDefault()
  cancelAnimationFrame(frame)
  aim = middle
  const next = clamp(pinch.zoom * spread(event.touches) / pinch.spread)
  if (next !== zoom.value) zoom.value = next
  else if (pinned) {
    // Same zoom, fingers moved together: drag the tree along with them.
    const el = viewport.value!, s = scale.value
    el.scrollLeft = (pinned.tx + halfAt(s)) * s - middle.x
    el.scrollTop = (pinned.ty + originAt(s)) * s - middle.y
  }
}
onMounted(() => {
  observer.observe(viewport.value!)
  for (const type of ['touchstart', 'touchmove', 'touchend', 'touchcancel'] as const) viewport.value!.addEventListener(type, touch, { passive: false })
  viewport.value!.addEventListener('wheel', wheel, { passive: false })
  center()
})
onUnmounted(() => observer.disconnect())

const view = computed(() => {
  const date = props.asOf
  if (date == null) return { persons: data.persons, events: data.events }
  return {
    persons: [...lifeDates(data.persons, data.events).values()].filter(p => p.id === props.focus.id || visibleAt(p.dob, date)).map(p => visibleAt(p.dod, date) ? p : { ...p, dod: '' }),
    events: data.events.filter(e => visibleAt(e.date, date)),
  }
})
const real = (person: Person) => data.persons.find(p => p.id === person.id) ?? person
const tree = computed(() => layout(view.value.persons, view.value.events,
  view.value.persons.find(p => p.id === props.focus.id) ?? props.focus, props.solo))
const narrow = computed(() => width.value < 740)
const sideW = computed(() => props.solo && !narrow.value && tree.value.lists.length ? 214 : 0)
// On a phone the lists live in a sheet opened from a button, so the tree keeps the screen.
const sheet = ref(false)
const listed = computed(() => tree.value.lists.reduce((n, list) => n + list.people.length, 0) + tree.value.loose.length)
// Lists open and close; long ones start closed so the column stays scannable.
const shut = reactive<Record<string, boolean>>({})
const isOpen = (list: { key: string, people: unknown[] }) => shut[list.key] === undefined ? list.people.length <= 6 : !shut[list.key]
watch(() => [props.solo, props.focus.id], () => { sheet.value = false })
const rulerW = computed(() => width.value < 740 ? 26 : 36)
const scale = computed(() => zoom.value / 100)
const margin = computed(() => sideW.value ? sideW.value + 22 : rulerW.value + 10)
const extent = computed(() => Math.max(...tree.value.folders.map(f => Math.abs(f.x))) + .5)
// Cards keep a readable size; wide generations scroll.
const gap = computed(() => width.value < 740 ? 30 : 34)
const pitch = computed(() => Math.min(288, Math.max(width.value < 740 ? 216 : 240, (width.value / 2 - margin.value) / extent.value)))
const row = computed(() => Math.max(190, Math.min(216, (height.value - 26) / 5)))
const cardH = computed(() => width.value < 740 ? 82 : 90)
const cardW = computed(() => Math.round(pitch.value - gap.value))
const size = (f: Folder) => cardW.value + (f.side === 'focus' ? 24 : 0)
const yMin = computed(() => tree.value.levels[0])
const yMax = computed(() => tree.value.levels[tree.value.levels.length - 1])
// Positions on the board never depend on the zoom level, so zooming only moves
// and scales the board as one piece instead of restyling every card and line.
const half = computed(() => extent.value * pitch.value)
const boardH = computed(() => (yMax.value - yMin.value) * row.value)
const padX = computed(() => Math.max(width.value / 2 - half.value * scale.value, margin.value))
const padY = computed(() => height.value / 2)
const posX = (x: number) => half.value + x * pitch.value
const posY = (level: number) => (level - yMin.value) * row.value
const isFocus = (folder: Folder) => folder.side === 'focus'

function center() {
  const el = viewport.value
  if (!el) return
  el.scrollLeft = (el.scrollWidth - el.clientWidth) / 2
  el.scrollTop = -yMin.value * row.value * scale.value
}

watch([width, height, () => props.focus.id, yMin, yMax, extent], center, { flush: 'post' })
// Zooming keeps one point of the tree fixed on screen: the pointer for a
// trackpad or mouse wheel, the midpoint of two fingers, or the middle of the
// view for the buttons. The board's own padding depends on the zoom level, so
// the point is remembered in tree coordinates (pixels from the selected person
// at 100%) and the scroll position is rebuilt from it once the page has resized.
const LIMITS = [15, 200]
const clamp = (value: number) => Math.min(LIMITS[1], Math.max(LIMITS[0], value))
const halfAt = (s: number) => Math.max(width.value / 2 / s, extent.value * pitch.value + margin.value / s)
const originAt = (s: number) => height.value / 2 / s - yMin.value * row.value
let aim: { x: number, y: number } | null = null
let pinned: { tx: number, ty: number } | null = null
let hold: { ax: number, ay: number, tx: number, ty: number } | null = null
const zooming = ref(false)
let settle = 0
watch(scale, (_, old) => {
  const el = viewport.value
  if (!el) return
  const ax = aim?.x ?? width.value / 2, ay = aim?.y ?? height.value / 2
  hold = { ax, ay, tx: pinned?.tx ?? (el.scrollLeft + ax) / old - halfAt(old), ty: pinned?.ty ?? (el.scrollTop + ay) / old - originAt(old) }
  // Cards would otherwise glide to their new spots half a second behind the zoom.
  zooming.value = true
  clearTimeout(settle)
  settle = window.setTimeout(() => { zooming.value = false }, 220)
}, { flush: 'sync' })
watch(scale, value => {
  const el = viewport.value
  if (!el || !hold) return
  el.scrollLeft = (hold.tx + halfAt(value)) * value - hold.ax
  el.scrollTop = (hold.ty + originAt(value)) * value - hold.ay
  hold = null
}, { flush: 'post' })
const within = (clientX: number, clientY: number) => { const r = viewport.value!.getBoundingClientRect(); return { x: clientX - r.left, y: clientY - r.top } }

// Buttons ease to the next step instead of jumping.
let frame = 0
function glide(target: number) {
  cancelAnimationFrame(frame)
  const from = zoom.value, to = clamp(target), start = performance.now()
  aim = pinned = null
  const step = (now: number) => {
    const t = Math.min(1, (now - start) / 170)
    zoom.value = from + (to - from) * (1 - (1 - t) ** 3)
    if (t < 1) frame = requestAnimationFrame(step)
  }
  frame = requestAnimationFrame(step)
}
const zoomBy = (points: number) => glide(Math.round((zoom.value + points) / 10) * 10)
async function resetZoom() {
  cancelAnimationFrame(frame)
  zoom.value = 80
  await nextTick()
  center()
}
// A trackpad pinch arrives as a wheel event with Ctrl held; so does Ctrl or Cmd plus the mouse wheel.
function wheel(event: WheelEvent) {
  if (!event.ctrlKey && !event.metaKey) return
  event.preventDefault()
  cancelAnimationFrame(frame)
  pinned = null
  aim = within(event.clientX, event.clientY)
  zoom.value = clamp(zoom.value * Math.exp(-event.deltaY * (event.deltaMode ? .05 : .01)))
}

let drag: { x: number, y: number, left: number, top: number } | null = null
function startPan(event: PointerEvent) {
  if (event.pointerType !== 'mouse' || event.button !== 0 || (event.target as Element).closest('button, .hit, .union-note, .wed-note')) return
  const el = viewport.value!
  el.setPointerCapture(event.pointerId)
  drag = { x: event.clientX, y: event.clientY, left: el.scrollLeft, top: el.scrollTop }
}
function pan(event: PointerEvent) {
  if (!drag || !viewport.value) return
  viewport.value.scrollLeft = drag.left + drag.x - event.clientX
  viewport.value.scrollTop = drag.top + drag.y - event.clientY
}

// Pointing at someone brings them and their parents, partners and children
// forward and fades everyone else, so one family can be read inside a crowd.
const hot = ref<string | null>(null)
const near = computed(() => {
  const id = hot.value
  const person = id && view.value.persons.find(p => p.id === id)
  if (!person) return null
  const ids = new Set([id, person.dadId, person.momId])
  for (const p of view.value.persons) if (p.dadId === id || p.momId === id) ids.add(p.id)
  for (const e of view.value.events) if (e.type === 'Marriage' && (e.pId === id || e.oId === id)) ids.add(e.pId === id ? e.oId : e.pId)
  return ids
})
// A previous zoom must not reposition the newly centered person.
watch(() => props.focus.id, () => {
  cancelAnimationFrame(frame)
  clearTimeout(settle)
  zooming.value = false
  // The cards now slide to new places under the mouse. Lighting each one that passes would make the tree flash, so
  // wait until they have arrived and then light whoever the mouse is resting on.
  clearTimeout(pointing)
  hot.value = wish = null
  quiet = true
  pointing = window.setTimeout(() => {
    quiet = false
    wish = viewport.value?.querySelector<HTMLElement>('.folder:hover')?.dataset.id ?? null
    hot.value = wish
  }, 450)
  aim = pinned = hold = null
  drag = null
}, { flush: 'sync' })
onUnmounted(() => { cancelAnimationFrame(frame); clearTimeout(settle); clearTimeout(pointing) })
// A fast mouse crosses many cards and the gaps between them. Following every one of those would fade the whole tree
// in and out many times a second, which the browser cannot keep up with. So the light stays on while the mouse
// crosses a gap, and it moves to another card only once the mouse has been on it for a moment.
let wish: string | null = null, pointing = 0, quiet = false
function point(folder: Folder | null, event: PointerEvent) {
  if (event.pointerType !== 'mouse') return
  wish = folder?.person.id ?? null
  if (quiet) return
  clearTimeout(pointing)
  if (wish === hot.value) return
  if (wish && !hot.value) hot.value = wish
  else pointing = window.setTimeout(() => { hot.value = wish }, wish ? 50 : 160)
}
// Nobody is lit while a line is being dragged out of a card. Whoever a lit line reaches is lit as well (an adoptive
// parent, say), or the line would cross their faded card.
const spot = computed(() => {
  if (wire.value || !near.value) return null
  const ids = new Set(near.value)
  for (const { from, to } of tree.value.edges) if (from.person.id === hot.value || to.person.id === hot.value) ids.add(from.person.id).add(to.person.id)
  return ids
})
const lit = (a: Folder, b: Folder) => !!spot.value && (a.person.id === hot.value || b.person.id === hot.value)
// Everyone else is faded by one sheet laid over the whole tree (`.veil`), with the lit cards and a second copy of
// their lines above it. Fading a hundred cards and two hundred lines one by one made a large tree stutter.
const top = computed(() => spot.value ? tree.value.edges.filter(e => lit(e.from, e.to)) : [])
const apart = (from: Folder, to: Folder) => to.x - from.x >= 1.4
// In edit mode a relationship can be clicked to change or remove it.
const over = ref('')
const revise = (kind: 'marriage' | 'parent', a: Folder, b: Folder, event: MouseEvent) =>
  props.editing && emit('relink', { kind, a: real(a.person), b: real(b.person), x: event.clientX, y: event.clientY })
const STEP = 13
const railY = (f: Folder, track = 0) => posY(f.level) + cardH.value / 2 + 10 + Math.min(track, 3) * STEP
// Several long marriage lines can leave one card; their labels would pile up there, so each is named at its far end instead.
const alone = (f: Folder, end: 'from' | 'to') => tree.value.edges.filter(e => e.marriage && apart(e.from, e.to) && e[end] === f).length === 1

// Editing: pull a line out of a card's dot, or drag a new card in from the edit bar.
// Dropping on a person connects the two; dropping on open canvas adds someone new.
const kinds: Link[] = ['parent', 'child', 'spouse', 'sibling']
const words = { parent: 'parent', child: 'child', spouse: 'spouse', sibling: 'sibling' }
const sideways = (kind: Link | null) => kind === 'spouse' || kind === 'sibling'
const board = ref<HTMLElement>()
const wire = ref<{ from: Folder | null, kind: Link | null, x: number, y: number, target: Folder | null, reason: string } | null>(null)
const why = (kind: Link, from: Person, to: Person | null) => props.blocked?.(kind, from, to) ?? ''
const halfH = (f: Folder) => (cardH.value + (isFocus(f) ? 12 : 0)) / 2

function track(event: PointerEvent) {
  const link = wire.value
  if (!link || !board.value || !viewport.value) return
  const rect = board.value.getBoundingClientRect()
  link.x = (event.clientX - rect.left) / scale.value
  link.y = (event.clientY - rect.top) / scale.value
  const id = document.elementFromPoint(event.clientX, event.clientY)?.closest<HTMLElement>('.folder')?.dataset.id
  const over = tree.value.folders.find(f => f.person.id === id && f !== link.from)
  link.target = over ? markRaw(over) : null
  if (link.from) {
    link.reason = link.target ? why(link.kind!, link.from.person, link.target.person) : ''
  } else {
    // A new card takes its relationship from where it lands on the person.
    const offset = link.target ? (link.y - posY(link.target.level)) / halfH(link.target) : 0
    link.kind = !link.target ? null : offset < -.34 ? 'parent' : offset > .34 ? 'child' : link.x < posX(link.target.x) ? 'sibling' : 'spouse'
    link.reason = link.target ? why(link.kind!, link.target.person, null) : ''
  }
  // Keep going when the pointer reaches an edge of the canvas.
  const view = viewport.value.getBoundingClientRect()
  const edge = (near: number, far: number, at: number) => at < near || at > far ? 0 : at < near + 36 ? -14 : at > far - 36 ? 14 : 0
  if (event.clientY >= view.top && event.clientY <= view.bottom) viewport.value.scrollBy(edge(view.left, view.right, event.clientX), edge(view.top, view.bottom, event.clientY))
}
function begin(from: Folder | null, kind: Link | null, event: PointerEvent) {
  if (event.button !== 0 || wire.value) return
  wire.value = { from: from && markRaw(from), kind, x: 0, y: 0, target: null, reason: '' }
  track(event)
  window.addEventListener('pointermove', track)
  window.addEventListener('pointerup', release)
  window.addEventListener('pointercancel', cancel)
  window.addEventListener('keydown', escape)
}
function cancel() {
  wire.value = null
  window.removeEventListener('pointermove', track)
  window.removeEventListener('pointerup', release)
  window.removeEventListener('pointercancel', cancel)
  window.removeEventListener('keydown', escape)
}
const escape = (event: KeyboardEvent) => { if (event.key === 'Escape') cancel() }
function release(event: PointerEvent) {
  track(event)
  const link = wire.value
  cancel()
  if (!link) return
  const at = { x: event.clientX, y: event.clientY }
  if (link.reason) emit('reject', link.reason)
  else if (link.from) emit('connect', { kind: link.kind!, from: link.from.person, to: link.target?.person ?? null, ...at })
  else if (link.target) emit('connect', { kind: link.kind!, from: link.target.person, to: null, ...at })
  else emit('reject', 'Drop the new card on a person: top for a parent, bottom for a child, left for a sibling, right for a spouse.')
}
onUnmounted(cancel)
const rubber = computed(() => {
  const link = wire.value
  if (!link?.from) return ''
  const from = link.from, x = posX(from.x), y = posY(from.level)
  let tx = link.x, ty = link.y
  if (link.target && !link.reason) {
    tx = posX(link.target.x)
    ty = posY(link.target.level) + (link.kind === 'child' ? -1 : link.kind === 'parent' ? 1 : 0) * halfH(link.target)
    if (sideways(link.kind)) tx += (tx > x ? -1 : 1) * size(link.target) / 2
  }
  if (sideways(link.kind)) return `M${x + (tx >= x ? 1 : -1) * size(from) / 2} ${y} L${tx} ${ty}`
  const sy = y + (link.kind === 'child' ? 1 : -1) * halfH(from), mid = (sy + ty) / 2
  return `M${x} ${sy} C${x} ${mid} ${tx} ${mid} ${tx} ${ty}`
})
const ghost = computed(() => {
  const link = wire.value
  if (!link || link.target) return null
  const dx = sideways(link.kind) ? (link.x >= posX(link.from!.x) ? 1 : -1) * cardW.value / 2 : 0
  const dy = link.kind === 'child' ? cardH.value / 2 : link.kind === 'parent' ? -cardH.value / 2 : 0
  return { left: link.x + dx + 'px', top: link.y + dy + 'px', width: cardW.value + 'px', height: cardH.value + 'px' }
})
const hint = computed(() => {
  const link = wire.value
  if (!link) return ''
  if (link.reason) return link.reason
  const target = link.target && name(link.target.person)
  if (!link.from) return target ? 'New ' + words[link.kind!] + ' of ' + target : 'New person'
  const from = name(link.from.person)
  if (!target) return 'New ' + words[link.kind!] + ' of ' + from
  return link.kind === 'spouse' ? 'Marry ' + from + ' and ' + target : link.kind === 'sibling' ? target + ' becomes ' + from + '’s sibling'
    : link.kind === 'child' ? target + ' becomes ' + from + '’s child' : target + ' becomes ' + from + '’s parent'
})
defineExpose({ center, zoomBy, resetZoom, startNew: (event: PointerEvent) => begin(null, null, event) })

function curve(a: Folder, b: Folder, marriage: boolean, lane: number) {
  const x = posX(a.x), y = posY(a.level), tx = posX(b.x), ty = posY(b.level)
  if (marriage && b.x - a.x < 1.4) return `M${x} ${y} H${tx}`
  // Lines down to children give way to any stacked marriage lines under the parents' row.
  const extra = marriage ? 0 : Math.min((tree.value.tracks.get(Math.min(a.level, b.level)) ?? 1) - 1, 3) * STEP * Math.sign(ty - y)
  const mid = marriage ? railY(a, lane) : (y + ty) / 2 - 2 + extra / 2 + lane * (row.value - cardH.value - 48 - Math.abs(extra))
  const radius = Math.min(20, Math.abs(tx - x) / 2, Math.abs(mid - y) - cardH.value / 2 - 2, Math.abs(ty - mid) - cardH.value / 2 - 2)
  const dx = Math.sign(tx - x) * radius
  if (!dx) return 'M' + x + ' ' + y + 'V' + ty
  // A child almost straight below its parent: one soft S in place of two cramped corners. It ends
  // where the other parent's full-size corner ends, so the two meet as a single line.
  const bend = Math.sign(ty - y) * Math.min(20, Math.abs(mid - y) - cardH.value / 2 - 2, Math.abs(ty - mid) - cardH.value / 2 - 2)
  if (!marriage && Math.abs(tx - x) < 60 && Math.abs(bend) >= 8) return `M${x} ${y} V${mid-bend} C${x} ${mid+bend/2} ${tx} ${mid-bend/2} ${tx} ${mid+bend} V${ty}`
  const dy = Math.sign(mid - y) * radius
  const end = Math.sign(ty - mid) * radius
  return `M${x} ${y} V${mid-dy} q0 ${dy} ${dx} ${dy} H${tx-dx} q${dx} 0 ${dx} ${end} V${ty}`
}
</script>

<template>
  <section ref="viewport" class="viewport" aria-label="Family tree by generation" tabindex="0"
    @pointerdown="startPan" @pointermove="pan" @lostpointercapture="drag = null">
    <div class="canvas" :style="{ width: 2 * (half * scale + padX) + 'px', height: boardH * scale + 2 * padY + 'px' }">
      <div v-if="sideW || listed" class="pins">
        <aside v-if="!narrow && sideW" class="side" :style="{ left: width - 222 + 'px', width: '214px', top: '6px', maxHeight: height - 12 + 'px' }">
          <article v-for="list in tree.lists" :key="list.key" class="roster" :class="{ shut: !isOpen(list) }">
            <button class="tab" :aria-expanded="isOpen(list)" @click="shut[list.key] = isOpen(list)">{{ list.title }}<b>{{ list.people.length }}</b><i class="mdi" :class="isOpen(list) ? 'mdi-chevron-up' : 'mdi-chevron-down'" /></button>
            <div v-if="isOpen(list)" class="names">
              <button v-for="{ person, label, side } in list.people" :key="person.id" :title="label + (side === 'blood' ? ' (by blood)' : ' (by marriage)')" @click="emit('select', real(person))">
                <i v-if="side === 'blood'" class="mdi mdi-water blood" aria-label="By blood" /><span>{{ name(person) }}</span><small :class="{ date: list.uniform }">{{ list.uniform ? years(person) : label }}</small>
              </button>
            </div>
          </article>
          <button v-if="tree.hidden" class="more-kin" @click="emit('full')">+ {{ tree.hidden }} more distant in the full tree</button>
        </aside>
        <aside v-if="!narrow && tree.loose.length" class="side low" :style="{ left: rulerW + 4 + 'px', width: '214px', top: height - 8 + 'px', maxHeight: '220px' }">
          <article class="roster loose">
            <span class="tab">Not connected<b>{{ tree.loose.length }}</b></span>
            <div class="names">
              <button v-for="person in tree.loose" :key="person.id" title="Not linked to anyone on this tree. Open to connect them." @click="emit('open', real(person))">
                <span>{{ name(person) }}</span><small class="date">{{ years(person) }}</small>
              </button>
            </div>
          </article>
        </aside>
        <template v-if="narrow && listed">
          <button v-if="!sheet" class="lists-toggle" :style="{ top: height - 10 + 'px' }" @click="sheet = true">
            <i class="mdi mdi-format-list-bulleted" /> {{ solo && tree.lists.length ? 'Relatives' : 'Not connected' }} <b>{{ listed }}</b>
          </button>
          <aside v-else class="side tray" :style="{ left: '6px', width: width - 12 + 'px', top: height - 6 + 'px', maxHeight: Math.round(height * .66) + 'px' }">
            <button class="circle" aria-label="Close list" @click="sheet = false"><i class="mdi mdi-close" /></button>
            <article v-for="list in (solo ? tree.lists : [])" :key="list.key" class="roster" :class="{ shut: !isOpen(list) }">
              <button class="tab" :aria-expanded="isOpen(list)" @click="shut[list.key] = isOpen(list)">{{ list.title }}<b>{{ list.people.length }}</b><i class="mdi" :class="isOpen(list) ? 'mdi-chevron-up' : 'mdi-chevron-down'" /></button>
              <div v-if="isOpen(list)" class="names">
                <button v-for="{ person, label, side } in list.people" :key="person.id" @click="emit('select', real(person))">
                  <i v-if="side === 'blood'" class="mdi mdi-water blood" aria-label="By blood" /><span>{{ name(person) }}</span><small :class="{ date: list.uniform }">{{ list.uniform ? years(person) : label }}</small>
                </button>
              </div>
            </article>
            <article v-if="tree.loose.length" class="roster loose">
              <span class="tab">Not connected<b>{{ tree.loose.length }}</b></span>
              <div class="names">
                <button v-for="person in tree.loose" :key="person.id" @click="emit('open', real(person))"><span>{{ name(person) }}</span><small class="date">{{ years(person) }}</small></button>
              </div>
            </article>
          </aside>
        </template>
      </div>
      <div class="ruler" :style="{ width: rulerW + 'px' }">
        <div v-for="level in tree.levels" :key="level" class="generation" :class="{ current: level === 0 }"
          :style="{ top: padY + posY(level) * scale + 'px' }" :aria-label="level ? Math.abs(level) + (level < 0 ? ' generations above' : ' generations below') : 'Selected generation'">
          <i v-if="level < 0" class="mdi mdi-menu-up" />{{ String(Math.abs(level) + 1).padStart(2, '0') }}<i v-if="level > 0" class="mdi mdi-menu-down" />
        </div>
      </div>
      <div ref="board" class="board" :class="{ linking: wire, editing, zooming }" :style="{ width: 2 * half + 'px', height: boardH + 'px', transform: 'translate(' + padX + 'px,' + padY + 'px) scale(' + scale + ')' }">
        <div v-for="level in tree.levels.slice(1)" :key="level" class="gen-line" :style="{ top: posY(level) - row / 2 + 'px' }" />
        <svg class="wires" width="100%" height="100%" aria-hidden="true">
          <g :key="focus.id" class="paths">
            <path v-for="{ from, to, marriage, lane, ended, adoptive } in tree.edges" :key="from.person.id + '/' + to.person.id"
              :class="[{ marriage, ended, adoptive, over: over === from.person.id + '/' + to.person.id }, marriage && 't' + lane % 3]" :d="curve(from, to, marriage, lane)" />
          </g>
          <g v-if="editing && !wire">
            <path v-for="{ from, to, marriage, lane } in tree.edges" :key="from.person.id + '/' + to.person.id" class="hit" :d="curve(from, to, marriage, lane)"
              @pointerenter="over = from.person.id + '/' + to.person.id" @pointerleave="over = ''" @click="revise(marriage ? 'marriage' : 'parent', from, to, $event)">
              <title>{{ marriage ? 'Edit this marriage' : 'Edit this parent link' }}</title>
            </path>
          </g>
          <path v-if="rubber" class="rubber" :class="[wire!.kind, { blocked: wire!.reason }]" :d="rubber" />
        </svg>
        <svg class="wires above" width="100%" height="100%" aria-hidden="true">
          <g class="paths top">
            <path v-for="{ from, to, marriage, lane, ended, adoptive } in top" :key="from.person.id + '/' + to.person.id"
              :class="[{ marriage, ended, adoptive }, marriage && 't' + lane % 3, 'lit']" :d="curve(from, to, marriage, lane)" />
          </g>
        </svg>
        <template v-for="{from, to, marriage, ended, year, endYear, lane} in tree.edges" :key="from.person.id + '/' + to.person.id">
          <template v-if="marriage && apart(from, to)">
            <span v-if="alone(from, 'from')" class="wed-note" :class="[{ ended, lit: lit(from, to) }, 't' + lane % 3]" @click="revise('marriage', from, to, $event)" :style="{ top: railY(from, lane) + 'px', left: posX(from.x) + 14 + 'px' }">
              <i class="mdi" :class="ended ? 'mdi-heart-broken' : 'mdi-heart'" /> {{ name(to.person) }}<template v-if="ended"> · div. {{ endYear }}</template><template v-else-if="year"> · {{ year }}</template>
            </span>
            <span v-if="alone(to, 'to')" class="wed-note end" :class="[{ ended, lit: lit(from, to) }, 't' + lane % 3]" @click="revise('marriage', from, to, $event)" :style="{ top: railY(from, lane) + 'px', left: posX(to.x) - 14 + 'px' }">
              <i class="mdi" :class="ended ? 'mdi-heart-broken' : 'mdi-heart'" /> {{ name(from.person) }}<template v-if="ended"> · div. {{ endYear }}</template><template v-else-if="year"> · {{ year }}</template>
            </span>
          </template>
          <span v-if="marriage && !apart(from, to) && (ended || year || editing)" class="union-note" :class="{ ended, lit: lit(from, to) }" @click="revise('marriage', from, to, $event)"
            :style="{ top: posY(from.level) + 13 + 'px', left: (posX(from.x) + posX(to.x) + (size(from) - size(to))/2) / 2 + 'px' }">
            <i v-if="editing" class="mdi mdi-pencil" /><template v-if="ended">div.<br>{{ endYear }}</template><template v-else>{{ year }}</template>
          </span>
          <span v-if="marriage && !apart(from, to)" class="union" :class="{ ended, lit: lit(from, to) }"
            :style="{ top: posY(from.level) + 'px', left: (posX(from.x) + posX(to.x) + (size(from) - size(to))/2) / 2 + 'px' }" :title="ended ? 'Divorced' : 'Marriage'">
            <i class="mdi" :class="ended ? 'mdi-heart-broken-outline' : 'mdi-heart-outline'" />
          </span>
        </template>
        <TransitionGroup name="person" :css="asOf == null">
          <article v-for="folder in tree.folders" :key="folder.person.id" class="folder"
            :data-id="folder.person.id"
            @pointerenter="point(folder, $event)" @pointerleave="point(null, $event)"
            :class="[{ focus: isFocus(folder), connected: tree.parents.has(folder.person.id), source: wire?.from === folder,
              lit: spot?.has(folder.person.id), hot: !!spot && hot === folder.person.id,
              gone: asOf != null && folder.person.dod,
              aim: wire?.target === folder && !wire.reason, refuse: wire?.target === folder && wire.reason },
              wire?.target === folder && !wire.from ? 'zone-' + wire.kind : '']"
            :style="{ top: posY(folder.level) + 'px', left: posX(folder.x) + 'px', width: size(folder) + 'px',
              height: (cardH + (isFocus(folder) ? 12 : 0)) + 'px' }">
            <button class="cover" :title="name(folder.person)" @click="isFocus(folder) ? emit('open', real(folder.person)) : emit('select', real(folder.person))">
              <span class="tab">{{ folder.label }}</span>
              <Avatar :person="folder.person" />
              <span class="identity">
                <strong>{{ name(folder.person) }}</strong>
                <small><span class="date">{{ dates(folder.person, asOf) }}</span>{{ ageIn(folder.person, asOf) }}<em v-if="tree.adoptees.has(folder.person.id)" class="tag">adopted</em></small>
              </span>
            </button>
            <button v-if="fresh?.has(folder.person.id) && !editing" class="new-story" @click="emit('fresh', real(folder.person))">{{ fresh.get(folder.person.id) }}</button>
            <button v-else class="open-folder" :aria-label="'Open ' + name(folder.person) + ' folder'" title="Open folder" @click="emit('open', real(folder.person))">
              <i class="mdi mdi-folder-open-outline" />
            </button>
            <template v-if="editing">
              <button v-for="kind in kinds" :key="kind" class="handle" :class="kind" :disabled="!!why(kind, folder.person, null)"
                :title="why(kind, folder.person, null) || 'Drag to connect, or click to add a ' + words[kind]"
                :aria-label="'Add or connect a ' + words[kind] + ' of ' + name(folder.person)"
                @pointerdown.stop.prevent="begin(folder, kind, $event)">
                <i class="mdi" :class="kind === 'spouse' ? 'mdi-heart' : kind === 'sibling' ? 'mdi-account-multiple' : 'mdi-plus'" />
              </button>
            </template>
          </article>
        </TransitionGroup>
        <div class="veil" :class="{ on: spot }" />
        <div v-if="ghost" class="ghost" :style="ghost"><i class="mdi mdi-account-plus-outline" /> New person</div>
        <div v-if="wire" class="link-hint" :class="{ blocked: wire.reason }" :style="{ left: wire.x + 'px', top: wire.y + 'px' }">{{ hint }}</div>
      </div>
    </div>
  </section>
</template>
