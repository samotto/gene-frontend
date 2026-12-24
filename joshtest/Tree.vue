<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch, nextTick } from 'vue'
import type { Person } from '../src/types/models'
import { useDataStore } from '../src/stores/data'
import { layout, links, generations, type Folder } from './tree'
import { name, years } from './names'
import Avatar from './Avatar.vue'

const props = defineProps<{ focus: Person, extended: boolean, zoom: number }>()
const emit = defineEmits<{ select: [person: Person], open: [person: Person], browse: [folder: Folder] }>()
const data = useDataStore()
const viewport = ref<HTMLElement>()
const width = ref(1280)
const height = ref(720)
const observer = new ResizeObserver(([entry]) => {
  width.value = entry.contentRect.width
  height.value = entry.contentRect.height
})
onMounted(() => observer.observe(viewport.value!))
onUnmounted(() => observer.disconnect())
const folders = computed(() => layout(data.persons, data.events, props.focus, props.extended))
const edges = computed(() => links(folders.value, data.events))
const zoom = computed(() => props.zoom / 100)
const pitch = computed(() => Math.min(270, Math.max(184, (width.value - 138) / 5.15)))
const row = computed(() => Math.min(190, Math.max(108, height.value / 5)))
const boardW = computed(() => Math.max(width.value / zoom.value, pitch.value * 5.15 + 138))
const boardH = computed(() => Math.max(height.value / zoom.value, row.value * 5))
const cardH = computed(() => Math.min(row.value * .55, 88))
const cardW = computed(() => Math.round(pitch.value * .855))
const posX = (x: number) => boardW.value / 2 + x * pitch.value
const posY = (level: number) => boardH.value / 2 + (level - 2) * row.value
const isFocus = (folder: Folder) => folder.people[0].id === props.focus.id
const size = (folder: Folder) => cardW.value + (isFocus(folder) ? 26 : 0)
function center() {
  const el = viewport.value
  if (el) {
    el.scrollLeft = (el.scrollWidth - el.clientWidth) / 2
    el.scrollTop = (el.scrollHeight - el.clientHeight) / 2
  }
}
watch([boardW, boardH, zoom, () => props.focus.id], () => nextTick(center), { immediate: true })
defineExpose({ center })

function curve(a: Folder, b: Folder) {
  const x = posX(a.x), y = posY(a.level), tx = posX(b.x), ty = posY(b.level)
  const mid = (y + ty) / 2
  const radius = Math.min(23, (row.value - cardH.value) / 2 - 3, Math.abs(tx - x) / 2)
  const step = Math.sign(tx - x) * radius
  if (!step) return 'M' + x + ' ' + y + 'V' + ty
  return `M${x} ${y} V${mid-radius} q0 ${radius} ${step} ${radius} H${tx-step} q${step} 0 ${step} ${radius} V${ty}`
}

function choose(folder: Folder) {
  if (folder.people.length > 1) emit('browse', folder)
  else if (isFocus(folder)) emit('open', props.focus)
  else emit('select', folder.people[0])
}
</script>

<template>
  <section ref="viewport" class="viewport" aria-label="Five generations">
    <div :style="{ width: boardW * zoom + 'px', height: boardH * zoom + 'px', overflow: 'hidden' }">
      <div class="board" :style="{ width: boardW + 'px', height: boardH + 'px', transform: 'scale(' + zoom + ')' }">
        <div v-for="(label, level) in generations" :key="level" class="generation" :class="{ current: level === 2 }" :style="{ top: posY(level) + 'px' }">
          <span>0{{ level + 1 }}</span>{{ label }}
        </div>

        <svg class="wires" width="100%" height="100%" aria-hidden="true">
          <g :key="focus.id + extended" class="paths">
            <template v-for="{ from, to, marriage } in edges" :key="from.key + '/' + to.key">
              <line v-if="marriage" :x1="posX(from.x)" :y1="posY(from.level)" :x2="posX(to.x)" :y2="posY(to.level)" />
              <path v-else :d="curve(from, to)" />
            </template>
          </g>
        </svg>
        <template v-for="edge in edges" :key="edge.from.key + edge.to.key">
          <span v-if="edge.marriage" class="union" :style="{ top: posY(edge.from.level) + 'px', left: (posX(edge.from.x) + posX(edge.to.x) + (size(edge.from) - size(edge.to))/2) / 2 + 'px' }" title="Marriage">
            <i class="mdi mdi-heart-outline" />
          </span>
        </template>
        <template v-for="(label, level) in generations" :key="label">
          <div v-if="!folders.some(f => f.level === level)"
            class="empty-row" :style="{ top: posY(level) + 'px' }">
            <i class="mdi mdi-folder-outline" /> No {{ label.toLowerCase() }} recorded
          </div>
        </template>

        <TransitionGroup name="person">
          <article v-for="folder in folders" :key="folder.key" class="folder"
            :class="{ focus: isFocus(folder), group: folder.people.length > 1, compact: cardW < 174, short: cardH < 71,
              connected: edges.some(e => !e.marriage && e.from === folder) }"
            :style="{ top: posY(folder.level) + 'px', left: posX(folder.x) + 'px', width: size(folder) + 'px',
              height: (cardH + (isFocus(folder) ? 12 : 0)) + 'px' }">
            <button class="cover" :title="folder.people.length === 1 ? name(folder.people[0]) : folder.label" @click="choose(folder)">
              <span class="tab">{{ folder.label }}</span>
              <template v-if="folder.people.length === 1">
                <Avatar :person="folder.people[0]" />
                <span class="identity">
                  <strong>{{ name(folder.people[0]) }}</strong>
                  <small v-if="years(folder.people[0])">{{ years(folder.people[0]) }}</small>
                </span>
              </template>
              <template v-else>
                <span class="faces">
                  <Avatar v-for="member in folder.people.slice(0, 2)" :key="member.id" :person="member" />
                </span>
                <strong>{{ folder.people.length }} people</strong>
                <i class="mdi mdi-chevron-right" />
              </template>
            </button>
            <button v-if="folder.people.length === 1" class="open-folder"
              :aria-label="'Open ' + name(folder.people[0]) + ' folder'" title="Open folder" @click="emit('open', folder.people[0])">
              <i class="mdi mdi-folder-open-outline" />
            </button>
          </article>
        </TransitionGroup>
      </div>
    </div>
  </section>
</template>
