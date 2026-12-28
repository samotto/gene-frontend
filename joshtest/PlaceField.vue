<script setup lang="ts">
import { computed, onBeforeUnmount, ref } from 'vue'
import type { Location } from '../src/types/models'
import Inline from './Inline.vue'
import { findPlace, placeLabel, plain } from './places'

// A place typed straight into the sentence. Matching places are offered below; anything else is a new one.
const props = defineProps<{ places: Location[] }>()
const text = defineModel<string>({ required: true })
const root = ref<HTMLElement>()
const at = ref<{ left: string, top?: string, bottom?: string } | null>(null)
const picked = ref(-1)
const typed = ref(false)
const matches = computed(() => {
  const words = typed.value ? plain(text.value).split(' ').filter(Boolean) : []
  return props.places.filter(l => { const label = plain(placeLabel(l)); return words.every(word => label.includes(word)) })
    .sort((a, b) => placeLabel(a).localeCompare(placeLabel(b))).slice(0, 7)
})
const isNew = computed(() => typed.value && !!text.value.trim() && !findPlace(text.value, props.places).length)
function open() {
  const box = root.value!.getBoundingClientRect(), left = Math.max(8, Math.min(box.left, innerWidth - 308)) + 'px'
  at.value = box.bottom + 260 > innerHeight && box.top > 260 ? { left, bottom: innerHeight - box.top + 6 + 'px' } : { left, top: box.bottom + 6 + 'px' }
}
function start() { typed.value = false; picked.value = -1; open(); addEventListener('scroll', close, true) }
function close() { at.value = null; removeEventListener('scroll', close, true) }
onBeforeUnmount(close)
function input() { typed.value = true; picked.value = -1; open() }
function choose(place: Location) { text.value = placeLabel(place); close() }
function keys(event: KeyboardEvent) {
  if (!at.value) return
  const n = matches.value.length
  if (event.key === 'ArrowDown' && n) picked.value = (picked.value + 1) % n
  else if (event.key === 'ArrowUp' && n) picked.value = (picked.value - 1 + n) % n
  else if (event.key === 'Enter' && picked.value >= 0) { event.stopPropagation(); choose(matches.value[picked.value]) }
  else return
  event.preventDefault()
}
</script>

<template>
  <span ref="root" @focusin="start" @focusout="close" @input="input" @keydown="keys"><Inline v-model="text" name="event-place" placeholder="add a place" label="Place" /></span>
  <Teleport to="body">
    <ul v-if="at && (matches.length || isNew)" class="place-list" :style="at" aria-label="Places">
      <li v-for="(place, index) in matches" :key="place.id"><button type="button" tabindex="-1" :class="{ on: index === picked }" @pointerdown.prevent @click="choose(place)">
        {{ place.name }}<small v-if="place.city || place.state">{{ [place.city, place.state].filter(Boolean).join(', ') }}</small></button></li>
      <li v-if="isNew" class="new"><i class="mdi mdi-map-marker-plus-outline" aria-hidden="true" /> “{{ text.trim() }}” will be added as a new place</li>
    </ul>
  </Teleport>
</template>
