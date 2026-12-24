<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import type { Person } from '../src/types/models'
import type { Link, Slot } from './edits'
import { name } from './names'

export interface Quick {
  kind: Link
  anchor: Person
  /** An existing person being connected; null when a new person is being added. */
  other: Person | null
  x: number
  y: number
  /** Parent slot this link fills, and whether we still need to ask which one. */
  slot: Slot
  askSlot: boolean
  co: Person | null
  last: string
}
const props = defineProps<{ request: Quick, busy: boolean, error: string }>()
const emit = defineEmits<{ submit: [form: { first: string, last: string, slot: Slot, withCo: boolean }], cancel: [] }>()
const first = ref('')
const last = ref(props.request.last)
const slot = ref<Slot>(props.request.slot)
const withCo = ref(true)
const card = ref<HTMLFormElement>()
const place = ref({ left: '0px', top: '0px' })
onMounted(() => {
  const el = card.value!
  place.value = {
    left: Math.max(12, Math.min(props.request.x - el.offsetWidth / 2, window.innerWidth - el.offsetWidth - 12)) + 'px',
    top: Math.max(12, Math.min(props.request.y + 14, window.innerHeight - el.offsetHeight - 12)) + 'px',
  }
  el.querySelector<HTMLElement>('input, button.choice')?.focus()
})
const word = { parent: 'parent', child: 'child', spouse: 'spouse' }
const title = computed(() => {
  const { kind, anchor, other } = props.request
  if (!other) return 'New ' + word[kind] + ' of ' + name(anchor)
  return kind === 'child' ? name(other) + ' → child of ' + name(anchor) : name(anchor) + ' → child of ' + name(other)
})
const parent = computed(() => props.request.kind === 'child' ? props.request.anchor : props.request.other)
const ready = computed(() => !!props.request.other || !!(first.value.trim() || last.value.trim()))
</script>

<template>
  <div class="quick-backdrop" @pointerdown.self="emit('cancel')" @keydown.esc="emit('cancel')">
    <form ref="card" class="quick" :style="place" @submit.prevent="ready && !busy && emit('submit', { first, last, slot, withCo })">
      <h2>{{ title }}</h2>
      <template v-if="!request.other">
        <label>First name<input v-model="first" name="first" autocomplete="off" /></label>
        <label>Last name<input v-model="last" name="last" autocomplete="off" /></label>
      </template>
      <fieldset v-if="request.askSlot">
        <legend>{{ parent ? name(parent) + ' is the' : 'Add as' }}</legend>
        <button v-for="option in (['dadId', 'momId'] as const)" :key="option" type="button" class="choice"
          :aria-pressed="slot === option" @click="slot = option">{{ option === 'dadId' ? 'Father' : 'Mother' }}</button>
      </fieldset>
      <label v-if="request.co" class="check"><input v-model="withCo" type="checkbox" /> Also child of {{ name(request.co) }}</label>
      <p v-if="error" role="alert">{{ error }}</p>
      <div class="quick-actions">
        <button type="button" class="pill" @click="emit('cancel')">Cancel</button>
        <button class="pill accent" :disabled="!ready || busy">{{ busy ? 'Saving…' : request.other ? 'Connect' : 'Add' }}</button>
      </div>
    </form>
  </div>
</template>
