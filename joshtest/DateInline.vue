<script setup lang="ts">
import { computed, onBeforeUnmount, ref } from 'vue'
import Inline from './Inline.vue'
import { dateChoices, dateLabel } from './dateInput'

// A date typed straight into the sentence. When it could mean two days, such as 3/4/1975, both are offered below it.
defineProps<{ name: string, label: string, placeholder?: string }>()
const text = defineModel<string>({ required: true })
const root = ref<HTMLElement>()
const at = ref<{ left: string, top?: string, bottom?: string } | null>(null)
const choices = computed(() => dateChoices(text.value))
function open() {
  const box = root.value!.getBoundingClientRect(), left = Math.max(8, Math.min(box.left, innerWidth - 308)) + 'px'
  at.value = box.bottom + 150 > innerHeight && box.top > 150 ? { left, bottom: innerHeight - box.top + 6 + 'px' } : { left, top: box.bottom + 6 + 'px' }
}
function start() { open(); addEventListener('scroll', close, true) }
function close() { at.value = null; removeEventListener('scroll', close, true) }
onBeforeUnmount(close)
function choose(iso: string) { text.value = dateLabel(iso); close() }
</script>

<template>
  <span ref="root" @focusin="start" @focusout="close" @input="open"><Inline v-model="text" :name="name" :placeholder="placeholder || 'add a date'" :label="label" :invalid="choices.length !== 1" /></span>
  <Teleport to="body">
    <ul v-if="at && choices.length > 1" class="place-list" :style="at" aria-label="Which date did you mean?">
      <li class="ask">Which date did you mean?</li>
      <li v-for="iso in choices" :key="iso"><button type="button" @pointerdown.prevent @click="choose(iso)">{{ dateLabel(iso) }}</button></li>
    </ul>
  </Teleport>
</template>
