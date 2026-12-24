<script setup lang="ts">
import { computed, markRaw, onMounted, onUnmounted, ref, watch, nextTick } from 'vue'
import type { Person } from '../src/types/models'
import { useDataStore } from '../src/stores/data'
import { layout, type Folder } from './tree'
import type { Link } from './edits'
import { name, years } from './names'
import Avatar from './Avatar.vue'

const props = defineProps<{ focus: Person, editing?: boolean, solo?: boolean, blocked?: (kind: Link, from: Person, to: Person | null) => string }>()
const zoom = defineModel<number>('zoom', { required: true })
const emit = defineEmits<{ select: [person: Person], open: [person: Person],
  connect: [link: { kind: Link, from: Person, to: Person | null, x: number, y: number }], reject: [reason: string] }>()
const data = useDataStore()
const viewport = ref<HTMLElement>()
const width = ref(1280)
const height = ref(720)
const observer = new ResizeObserver(([entry]) => {
  width.value = entry.contentRect.width
  height.value = entry.contentRect.height
})
onMounted(() => {
  observer.observe(viewport.value!)
  center()
})
onUnmounted(() => observer.disconnect())

const tree = computed(() => layout(data.persons, data.events, props.focus, props.solo))
const scale = computed(() => zoom.value / 100)
const margin = computed(() => width.value < 740 ? 42 : 68)
const extent = computed(() => Math.max(...tree.value.folders.map(f => Math.abs(f.x)), ...tree.value.lists.map(list => Math.abs(list.x))) + .5)
// Cards keep a readable size instead of shrinking to fit; wide generations scroll, and Fit tree shows everything.
const gap = computed(() => width.value < 740 ? 30 : 34)
const pitch = computed(() => Math.min(288, Math.max(width.value < 740 ? 216 : 240, (width.value / 2 - margin.value) / extent.value)))
const row = computed(() => Math.max(190, Math.min(216, (height.value - 26) / 5)))
const cardH = computed(() => width.value < 740 ? 82 : 90)
const cardW = computed(() => Math.round(pitch.value - gap.value))
const size = (f: Folder) => cardW.value + (f.side === 'focus' ? 24 : 0)
const yMin = computed(() => tree.value.levels[0])
const yMax = computed(() => tree.value.levels[tree.value.levels.length - 1])
const halfWidth = computed(() => Math.max(width.value / 2 / scale.value, extent.value * pitch.value + margin.value / scale.value))
const boardH = computed(() => (yMax.value - yMin.value) * row.value + height.value / scale.value)
const posX = (x: number) => halfWidth.value + x * pitch.value
const posY = (level: number) => height.value / 2 / scale.value + (level - yMin.value) * row.value
const isFocus = (folder: Folder) => folder.side === 'focus'

function center() {
  const el = viewport.value
  if (!el) return
  el.scrollLeft = (el.scrollWidth - el.clientWidth) / 2
  el.scrollTop = -yMin.value * row.value * scale.value
}

async function fit() {
  const horizontal = (width.value / 2 - margin.value) / (extent.value * pitch.value)
  const vertical = height.value / ((yMax.value - yMin.value + 1) * row.value)
  zoom.value = Math.max(1, Math.floor(100 * Math.min(horizontal, vertical, 1)))
  await nextTick()
  const el = viewport.value
  if (el) {
    el.scrollLeft = (el.scrollWidth - el.clientWidth) / 2
    el.scrollTop = (el.scrollHeight - el.clientHeight) / 2
  }
}
watch([width, height, () => props.focus.id, yMin, yMax, extent], center, { flush: 'post' })
// Keep the same point in the viewport when zooming a distant branch.
watch(scale, (value, old) => {
  const el = viewport.value
  if (!el) return
  const oldCenter = Math.max(0, extent.value * pitch.value * old + margin.value - width.value / 2)
  const x = el.scrollLeft - oldCenter
  el.scrollLeft = (el.scrollWidth - el.clientWidth) / 2 + x * value / old
  el.scrollTop *= value / old
}, { flush: 'post' })


let drag: { x: number, y: number, left: number, top: number } | null = null
function startPan(event: PointerEvent) {
  if (event.pointerType !== 'mouse' || event.button !== 0 || (event.target as Element).closest('button')) return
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
  const person = id && data.persons.find(p => p.id === id)
  if (!person) return null
  const ids = new Set([id, person.dadId, person.momId])
  for (const p of data.persons) if (p.dadId === id || p.momId === id) ids.add(p.id)
  for (const e of data.events) if (e.type === 'Marriage' && (e.pId === id || e.oId === id)) ids.add(e.pId === id ? e.oId : e.pId)
  return ids
})
const point = (folder: Folder | null, event: PointerEvent) => { if (event.pointerType === 'mouse') hot.value = folder?.person.id ?? null }
const lit = (a: Folder, b: Folder) => a.person.id === hot.value || b.person.id === hot.value
// Lit lines are drawn last so they sit on top of the faded ones.
const drawn = computed(() => hot.value ? [...tree.value.edges].sort((a, b) => +lit(a.from, a.to) - +lit(b.from, b.to)) : tree.value.edges)
const apart = (from: Folder, to: Folder) => to.x - from.x >= 1.4
const railY = (f: Folder) => posY(f.level) + cardH.value / 2 + 10
// Several long marriage lines can leave one card; their labels would pile up there, so each is named at its far end instead.
const alone = (f: Folder, end: 'from' | 'to') => tree.value.edges.filter(e => e.marriage && apart(e.from, e.to) && e[end] === f).length === 1

// Editing: pull a line out of a card's dot, or drag a new card in from the edit bar.
// Dropping on a person connects the two; dropping on open canvas adds someone new.
const kinds: Link[] = ['parent', 'child', 'spouse']
const words = { parent: 'parent', child: 'child', spouse: 'spouse' }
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
    link.kind = !link.target ? null : offset < -.34 ? 'parent' : offset > .34 ? 'child' : 'spouse'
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
  else emit('reject', 'Drop the new card on a person: top for a parent, bottom for a child, middle for a spouse.')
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
    if (link.kind === 'spouse') tx += (tx > x ? -1 : 1) * size(link.target) / 2
  }
  if (link.kind === 'spouse') return `M${x + (tx >= x ? 1 : -1) * size(from) / 2} ${y} L${tx} ${ty}`
  const sy = y + (link.kind === 'child' ? 1 : -1) * halfH(from), mid = (sy + ty) / 2
  return `M${x} ${sy} C${x} ${mid} ${tx} ${mid} ${tx} ${ty}`
})
const ghost = computed(() => {
  const link = wire.value
  if (!link || link.target) return null
  const dx = link.kind === 'spouse' ? (link.x >= posX(link.from!.x) ? 1 : -1) * cardW.value / 2 : 0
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
  return link.kind === 'spouse' ? 'Marry ' + from + ' and ' + target
    : link.kind === 'child' ? target + ' becomes ' + from + '’s child' : target + ' becomes ' + from + '’s parent'
})
defineExpose({ center, fit, startNew: (event: PointerEvent) => begin(null, null, event) })

function curve(a: Folder, b: Folder, marriage: boolean, lane: number) {
  const x = posX(a.x), y = posY(a.level), tx = posX(b.x), ty = posY(b.level)
  if (marriage && b.x - a.x < 1.4) return `M${x} ${y} H${tx}`
  const mid = marriage ? y + cardH.value / 2 + 10 : (y + ty) / 2 - 2 + lane * (row.value - cardH.value - 48)
  const radius = Math.min(20, Math.abs(tx - x) / 2, Math.abs(mid - y) - cardH.value / 2 - 2, Math.abs(ty - mid) - cardH.value / 2 - 2)
  const dx = Math.sign(tx - x) * radius
  if (!dx) return 'M' + x + ' ' + y + 'V' + ty
  const dy = Math.sign(mid - y) * radius
  const end = Math.sign(ty - mid) * radius
  return `M${x} ${y} V${mid-dy} q0 ${dy} ${dx} ${dy} H${tx-dx} q${dx} 0 ${dx} ${end} V${ty}`
}
</script>

<template>
  <section ref="viewport" class="viewport" aria-label="Family tree by generation" tabindex="0"
    @pointerdown="startPan" @pointermove="pan" @lostpointercapture="drag = null">
    <div class="canvas" :style="{ width: 2 * halfWidth * scale + 'px', height: boardH * scale + 'px' }">
      <div class="ruler" :style="{ '--gen-space': row * scale + 'px' }">
        <div v-for="(level, i) in tree.levels" :key="level" class="generation" :class="{ current: level === 0 }"
          :style="{ top: posY(level) * scale + 'px' }" :aria-label="'Generation ' + (i + 1)">
          <small v-if="row * scale >= 58">Gen</small>{{ String(i + 1).padStart(2, '0') }}
        </div>
      </div>
      <div ref="board" class="board" :class="{ linking: wire, editing, spot: near && !wire }" :style="{ width: 2 * halfWidth + 'px', height: boardH + 'px', transform: 'scale(' + scale + ')' }">
        <svg class="wires" width="100%" height="100%" aria-hidden="true">
          <g :key="focus.id" class="paths">
            <path v-for="{ from, to, marriage, lane, ended, adoptive } in drawn" :key="from.person.id + '/' + to.person.id"
              :class="{ marriage, ended, adoptive, lit: lit(from, to) }" :d="curve(from, to, marriage, lane)" />
          </g>
          <path v-if="rubber" class="rubber" :class="[wire!.kind, { blocked: wire!.reason }]" :d="rubber" />
        </svg>
        <template v-for="{from, to, marriage, ended, year, endYear} in tree.edges" :key="from.person.id + '/' + to.person.id">
          <template v-if="marriage && apart(from, to)">
            <span v-if="alone(from, 'from')" class="wed-note" :class="{ ended, lit: lit(from, to) }" :style="{ top: railY(from) + 'px', left: posX(from.x) + 14 + 'px' }">
              <i class="mdi" :class="ended ? 'mdi-heart-broken' : 'mdi-heart'" /> {{ name(to.person) }}<template v-if="ended"> · div. {{ endYear }}</template><template v-else-if="year"> · {{ year }}</template>
            </span>
            <span v-if="alone(to, 'to')" class="wed-note end" :class="{ ended, lit: lit(from, to) }" :style="{ top: railY(from) + 'px', left: posX(to.x) - 14 + 'px' }">
              <i class="mdi" :class="ended ? 'mdi-heart-broken' : 'mdi-heart'" /> {{ name(from.person) }}<template v-if="ended"> · div. {{ endYear }}</template><template v-else-if="year"> · {{ year }}</template>
            </span>
          </template>
          <span v-if="marriage && !apart(from, to) && (ended || year)" class="union-note" :class="{ ended, lit: lit(from, to) }"
            :style="{ top: posY(from.level) + 13 + 'px', left: (posX(from.x) + posX(to.x) + (size(from) - size(to))/2) / 2 + 'px' }">
            <template v-if="ended">div.<br>{{ endYear }}</template><template v-else>{{ year }}</template>
          </span>
          <span v-if="marriage && !apart(from, to)" class="union" :class="{ ended, lit: lit(from, to) }"
            :style="{ top: posY(from.level) + 'px', left: (posX(from.x) + posX(to.x) + (size(from) - size(to))/2) / 2 + 'px' }" :title="ended ? 'Divorced' : 'Marriage'">
            <i class="mdi" :class="ended ? 'mdi-heart-broken-outline' : 'mdi-heart-outline'" />
          </span>
        </template>
        <TransitionGroup name="person">
          <article v-for="folder in tree.folders" :key="folder.person.id" class="folder"
            :data-id="folder.person.id"
            @pointerenter="point(folder, $event)" @pointerleave="point(null, $event)"
            :class="[{ focus: isFocus(folder), connected: tree.parents.has(folder.person.id), source: wire?.from === folder,
              lit: near?.has(folder.person.id), hot: hot === folder.person.id,
              aim: wire?.target === folder && !wire.reason, refuse: wire?.target === folder && wire.reason },
              wire?.target === folder && !wire.from ? 'zone-' + wire.kind : '']"
            :style="{ top: posY(folder.level) + 'px', left: posX(folder.x) + 'px', width: size(folder) + 'px',
              height: (cardH + (isFocus(folder) ? 12 : 0)) + 'px' }">
            <button class="cover" :title="name(folder.person)" @click="isFocus(folder) ? emit('open', folder.person) : emit('select', folder.person)">
              <span class="tab">{{ folder.label }}</span>
              <Avatar :person="folder.person" />
              <span class="identity">
                <strong>{{ name(folder.person) }}</strong>
                <small v-if="years(folder.person) || tree.adoptees.has(folder.person.id)">{{ years(folder.person) }}<em v-if="tree.adoptees.has(folder.person.id)" class="tag">adopted</em></small>
              </span>
            </button>
            <button class="open-folder" :aria-label="'Open ' + name(folder.person) + ' folder'" title="Open folder" @click="emit('open', folder.person)">
              <i class="mdi mdi-folder-open-outline" />
            </button>
            <template v-if="editing">
              <button v-for="kind in kinds" :key="kind" class="handle" :class="kind" :disabled="!!why(kind, folder.person, null)"
                :title="why(kind, folder.person, null) || 'Drag to connect, or click to add a ' + words[kind]"
                :aria-label="'Add or connect a ' + words[kind] + ' of ' + name(folder.person)"
                @pointerdown.stop.prevent="begin(folder, kind, $event)">
                <i class="mdi" :class="kind === 'spouse' ? 'mdi-heart' : 'mdi-plus'" />
              </button>
            </template>
          </article>
        </TransitionGroup>
        <article v-for="list in tree.lists" :key="list.key" class="folder roster"
          :style="{ top: posY(list.level) - cardH / 2 + 'px', left: posX(list.x) + 'px', width: cardW + 'px', maxHeight: row - 44 + 'px' }">
          <span class="tab">{{ list.title }}<b>{{ list.people.length }}</b></span>
          <div class="names">
            <button v-for="{ person, label } in list.people" :key="person.id" :title="label + ': show ' + name(person) + '’s family'" @click="emit('select', person)">
              <span>{{ name(person) }}</span><small>{{ list.uniform ? years(person) : label }}</small>
            </button>
          </div>
        </article>
        <div v-if="ghost" class="ghost" :style="ghost"><i class="mdi mdi-account-plus-outline" /> New person</div>
        <div v-if="wire" class="link-hint" :class="{ blocked: wire.reason }" :style="{ left: wire.x + 'px', top: wire.y + 'px' }">{{ hint }}</div>
      </div>
    </div>
  </section>
</template>
