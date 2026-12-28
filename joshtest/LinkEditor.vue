<script setup lang="ts">
import { onMounted, onUnmounted, reactive, ref } from 'vue'
import type { Person } from '../src/types/models'
import { SLOTS, type Edits, type Slot } from './edits'
import { name } from './names'
import { stripHeight } from './mode'

/** `marriage`: a and b are the couple. `parent`: a is the parent, b the child. */
export interface Relink { kind: 'marriage' | 'parent', a: Person, b: Person, x: number, y: number }
const props = defineProps<{ request: Relink, tools: Edits }>()
const emit = defineEmits<{ close: [] }>()
const { kind, a, b } = props.request
const tools = props.tools
const { wed, split } = tools.marriageOf(a, b)
const adoption = tools.adoptionOf(a, b)
const current = tools.slotOf(a, b)
const form = reactive({ wedOn: wed?.date ?? '', divorced: !!split, divorcedOn: split?.date ?? '',
  slot: (current ?? 'dadId') as Slot, adopted: !!adoption, adoptedOn: adoption?.date ?? '' })
// The role can only be swapped when the child's other parent slot is empty.
const canSwap = !!current && SLOTS.some(slot => slot !== current && !tools.find(b[slot]))
const confirming = ref(false)
const valid = (date: string) => !date || /^\d{4}(-\d{2}(-\d{2})?)?$/.test(date)
async function save() {
  if (![form.wedOn, form.divorcedOn, form.adoptedOn].every(valid)) return
  const done = kind === 'marriage' ? await tools.reviseMarriage(a, b, form) : await tools.reviseParent(a, b, form)
  if (done) emit('close')
}
async function remove() {
  if (await (kind === 'marriage' ? tools.removeMarriage(a, b) : tools.removeParent(a, b))) emit('close')
}

const card = ref<HTMLFormElement>()
const place = ref({ left: '0px', top: '0px' })
function settle() {
  const el = card.value
  if (!el) return
  place.value = {
    left: Math.max(12, Math.min(props.request.x - el.offsetWidth / 2, window.innerWidth - el.offsetWidth - 12)) + 'px',
    top: Math.max(12 + stripHeight, Math.min(props.request.y + 14, window.innerHeight - el.offsetHeight - 12)) + 'px',
  }
}
const sizes = new ResizeObserver(settle)
onMounted(() => { settle(); sizes.observe(card.value!); card.value!.querySelector<HTMLElement>('input')?.focus() })
onUnmounted(() => sizes.disconnect())
</script>

<template>
  <div class="quick-backdrop" @pointerdown.self="emit('close')" @keydown.esc="emit('close')">
    <form ref="card" class="quick" :style="place" @submit.prevent="save">
      <h2>{{ kind === 'marriage' ? name(a) + ' & ' + name(b) : name(a) + ' → ' + name(b) }}</h2>
      <template v-if="kind === 'marriage'">
        <label>Married<input v-model="form.wedOn" name="wedOn" placeholder="YYYY-MM-DD" :aria-invalid="!valid(form.wedOn)" /></label>
        <label class="check"><input v-model="form.divorced" name="divorced" type="checkbox" /> Divorced</label>
        <label v-if="form.divorced">Divorce date<input v-model="form.divorcedOn" name="divorcedOn" placeholder="YYYY-MM-DD" :aria-invalid="!valid(form.divorcedOn)" /></label>
      </template>
      <template v-else>
        <fieldset>
          <legend>{{ name(a) }} is {{ name(b) }}’s</legend>
          <button v-for="slot in SLOTS" :key="slot" type="button" class="choice" :aria-pressed="form.slot === slot"
            :disabled="slot !== current && !canSwap" :title="slot !== current && !canSwap ? name(b) + ' already has someone recorded there' : ''"
            @click="form.slot = slot">{{ slot === 'dadId' ? 'Father' : 'Mother' }}</button>
        </fieldset>
        <label class="check"><input v-model="form.adopted" name="adopted" type="checkbox" /> Adoptive parent</label>
        <label v-if="form.adopted">Adoption date<input v-model="form.adoptedOn" name="adoptedOn" placeholder="YYYY-MM-DD" :aria-invalid="!valid(form.adoptedOn)" /></label>
      </template>
      <p class="hint">Dates can be a year, or a full date as YYYY-MM-DD.</p>
      <p v-if="tools.message.value" role="alert">{{ tools.message.value }}</p>
      <div class="quick-actions">
        <button v-if="!confirming" type="button" class="pill danger" @click="confirming = true">{{ kind === 'marriage' ? 'Remove marriage' : 'Disconnect' }}</button>
        <button v-else type="button" class="pill danger sure" :disabled="tools.busy.value" @click="remove">Yes, remove</button>
        <span class="spacer" />
        <button type="button" class="pill" @click="emit('close')">Cancel</button>
        <button class="pill accent" :disabled="tools.busy.value">{{ tools.busy.value ? 'Saving…' : 'Save' }}</button>
      </div>
    </form>
  </div>
</template>
