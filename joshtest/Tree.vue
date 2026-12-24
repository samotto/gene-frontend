<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch, nextTick } from 'vue'
import type { Person } from '../src/types/models'
import { useDataStore } from '../src/stores/data'
import { layout, type Folder } from './tree'
import { name, years } from './names'
import Avatar from './Avatar.vue'

const props = defineProps<{ focus: Person }>()
const zoom = defineModel<number>('zoom', { required: true })
const emit = defineEmits<{ select: [person: Person], open: [person: Person] }>()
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

const tree = computed(() => layout(data.persons, data.events, props.focus))
const scale = computed(() => zoom.value / 100)
const margin = computed(() => width.value < 740 ? 42 : 68)
const extent = computed(() => Math.max(...tree.value.folders.map(f => Math.abs(f.x))) + .5)
const pitch = computed(() => Math.min(245, Math.max(width.value < 900 ? 180 : 129, (width.value / 2 - margin.value) / extent.value)))
const row = computed(() => Math.max(114, Math.min(178, (height.value - 21) / 5)))
const cardH = computed(() => Math.min(Math.max(row.value * .47, 57), 82))
const cardW = computed(() => Math.round(pitch.value * .87))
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
defineExpose({ center, fit })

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

function curve(a: Folder, b: Folder, marriage: boolean, lane: number) {
  const x = posX(a.x), y = posY(a.level), tx = posX(b.x), ty = posY(b.level)
  if (marriage && b.x - a.x < 1.4) return `M${x} ${y} H${tx}`
  const mid = marriage ? y + cardH.value / 2 + 8 : (y + ty) / 2 - 2 + lane * (row.value - cardH.value - 39)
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
      <div class="board" :style="{ width: 2 * halfWidth + 'px', height: boardH + 'px', transform: 'scale(' + scale + ')' }">
        <svg class="wires" width="100%" height="100%" aria-hidden="true">
          <g :key="focus.id" class="paths">
            <path v-for="{ from, to, marriage, lane } in tree.edges" :key="from.person.id + '/' + to.person.id"
              :class="{ marriage }" :d="curve(from, to, marriage, lane)" />
          </g>
        </svg>
        <template v-for="{from, to, marriage} in tree.edges" :key="from.person.id + '/' + to.person.id">
          <span v-if="marriage && to.x - from.x < 1.4" class="union"
            :style="{ top: posY(from.level) + 'px', left: (posX(from.x) + posX(to.x) + (size(from) - size(to))/2) / 2 + 'px' }" title="Marriage">
            <i class="mdi mdi-heart-outline" />
          </span>
        </template>
        <TransitionGroup name="person">
          <article v-for="folder in tree.folders" :key="folder.person.id" class="folder"
            :class="{ focus: isFocus(folder), compact: cardW < 174, slim: cardW < 145, short: cardH < 71,
              connected: tree.parents.has(folder.person.id) }"
            :style="{ top: posY(folder.level) + 'px', left: posX(folder.x) + 'px', width: size(folder) + 'px',
              height: (cardH + (isFocus(folder) ? 12 : 0)) + 'px' }">
            <button class="cover" :title="name(folder.person)" @click="isFocus(folder) ? emit('open', folder.person) : emit('select', folder.person)">
              <span class="tab">{{ folder.label }}</span>
              <Avatar :person="folder.person" />
              <span class="identity">
                <strong>{{ name(folder.person) }}</strong>
                <small v-if="years(folder.person)">{{ years(folder.person) }}</small>
              </span>
            </button>
            <button class="open-folder" :aria-label="'Open ' + name(folder.person) + ' folder'" title="Open folder" @click="emit('open', folder.person)">
              <i class="mdi mdi-folder-open-outline" />
            </button>
          </article>
        </TransitionGroup>
      </div>
    </div>
  </section>
</template>
