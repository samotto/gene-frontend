<script setup lang="ts">
import { computed, onMounted, onUnmounted, reactive, ref, watch } from 'vue'
import type { Person } from '../src/types/models'
import { SLOTS, otherSlot, type Edits, type Link, type LinkForm, type Slot } from './edits'
import { name, option } from './names'
import { useDataStore } from '../src/stores/data'

export interface Quick {
  kind: Link
  anchor: Person
  /** An existing person being connected; null when a new person is being added. */
  other: Person | null
  x: number
  y: number
}
const props = defineProps<{ request: Quick, tools: Edits, busy: boolean, error: string }>()
const emit = defineEmits<{ submit: [kind: Link, other: Person | null, form: LinkForm], cancel: [] }>()
const { anchor } = props.request
const tools = props.tools
// Opened from a drag onto someone, the other person is fixed. Otherwise it can be a new person or anyone already recorded.
const data = useDataStore()
const picked = ref(props.request.other?.id ?? '')
const other = computed(() => tools.find(picked.value) ?? null)
const everyone = computed(() => data.persons.filter(p => p.id !== anchor.id).sort((a, b) => name(a).localeCompare(name(b))))
const kind = ref<Link>(props.request.kind)
const kinds: [Link, string][] = [['parent', 'Parent'], ['sibling', 'Sibling'], ['spouse', 'Spouse'], ['child', 'Child']]
const form = reactive({ first: '', last: '', maiden: '', born: '', died: '', slot: 'dadId' as Slot, coId: '', adopted: false, adoptedOn: '',
  wedOn: '', divorced: false, divorcedOn: '', share: { dadId: true, momId: true } })
const partners = tools.spouses(anchor)
if (partners.length === 1) form.coId = partners[0].id
const co = computed(() => kind.value === 'child' && !other.value ? partners.find(p => p.id === form.coId) ?? null : null)
const why = (k: Link) => tools.blocked(k, anchor, other.value)

// Which parent slot this link fills, and whether we have to ask.
const slots = computed<Slot[]>(() => {
  if (kind.value === 'parent') {
    const role = other.value && tools.roleOf(other.value)
    return tools.freeSlots(anchor).filter(slot => !role || slot === role)
  }
  if (kind.value !== 'child') return []
  const free = other.value ? tools.freeSlots(other.value) : [...SLOTS]
  const coRole = co.value && tools.roleOf(co.value)
  const role = tools.roleOf(anchor) ?? (coRole ? otherSlot(coRole) : null)
  return free.filter(slot => !role || slot === role)
})
watch(slots, list => { if (!list.includes(form.slot) && list.length) form.slot = list[0] }, { immediate: true })
const shared = computed(() => SLOTS.map(slot => ({ slot, parent: tools.find(anchor[slot]) }))
  .filter((s): s is { slot: Slot, parent: Person } => !!s.parent && (!other.value || !tools.find(other.value[s.slot]))))
// Children and siblings usually carry the family name; offer it until the user types their own.
const typedLast = ref(false)
watch(kind, k => { if (!typedLast.value) form.last = k === 'child' || k === 'sibling' ? anchor.last_name ?? '' : '' }, { immediate: true })

const sharing = computed(() => shared.value.filter(s => form.share[s.slot]).map(s => s.slot))
const ready = computed(() => !why(kind.value) && (!!other.value || !!(form.first.trim() || form.last.trim()))
  && (kind.value !== 'sibling' || sharing.value.length > 0) && (!['parent', 'child'].includes(kind.value) || slots.value.length > 0))
function submit() {
  if (!ready.value || props.busy) return
  emit('submit', kind.value, other.value, { first: form.first, last: form.last, maiden: form.maiden, born: form.born, died: form.died, slot: form.slot, co: co.value,
    adopted: form.adopted, adoptedOn: form.adoptedOn, wedOn: form.wedOn, divorced: form.divorced, divorcedOn: form.divorcedOn, share: sharing.value })
}

const card = ref<HTMLFormElement>()
const place = ref({ left: '0px', top: '0px' })
// Keep the whole form on screen, including when choosing an option makes it taller.
function settle() {
  const el = card.value
  if (!el) return
  place.value = {
    left: Math.max(12, Math.min(props.request.x - el.offsetWidth / 2, window.innerWidth - el.offsetWidth - 12)) + 'px',
    top: Math.max(12, Math.min(props.request.y + 14, window.innerHeight - el.offsetHeight - 12)) + 'px',
  }
}
const sizes = new ResizeObserver(settle)
onMounted(() => {
  settle()
  sizes.observe(card.value!)
  card.value!.querySelector<HTMLElement>('input[name=first], button.choice[aria-pressed=true]')?.focus()
})
onUnmounted(() => sizes.disconnect())
const who = computed(() => other.value ? name(other.value) : [form.first, form.last].join(' ').trim() || 'New person')
const role = (slot: Slot) => slot === 'dadId' ? 'Father' : 'Mother'
</script>

<template>
  <div class="quick-backdrop" @pointerdown.self="emit('cancel')" @keydown.esc="emit('cancel')">
    <form ref="card" class="quick" :style="place" @submit.prevent="submit">
      <h2>{{ other ? 'Connect ' + name(other) : 'Add a person' }}</h2>
      <label v-if="!request.other">Who
        <select v-model="picked" name="who">
          <option value="">A new person</option>
          <option v-for="p in everyone" :key="p.id" :value="p.id">{{ option(p, data.persons) }}</option>
        </select>
      </label>
      <fieldset>
        <legend>{{ who }} is {{ name(anchor) }}’s</legend>
        <button v-for="[value, label] in kinds" :key="value" type="button" class="choice" :aria-pressed="kind === value"
          :disabled="!!why(value)" :title="why(value)" @click="kind = value">{{ label }}</button>
      </fieldset>
      <template v-if="!other">
        <div class="pair">
          <label>First name<input v-model="form.first" name="first" autocomplete="off" /></label>
          <label>Last name <small>current</small><input v-model="form.last" name="last" autocomplete="off" @input="typedLast = true" /></label>
        </div>
        <div class="pair">
          <label>Born<input v-model="form.born" name="born" type="date" /></label>
          <label>Died<input v-model="form.died" name="died" type="date" /></label>
        </div>
        <label>Birth surname <small>maiden name, if different</small><input v-model="form.maiden" name="maiden" autocomplete="off" placeholder="Blank uses the parents’ surname" /></label>
      </template>

      <fieldset v-if="(kind === 'parent' || kind === 'child') && slots.length > 1">
        <legend>{{ kind === 'child' ? name(anchor) + ' is the' : 'As ' + name(anchor) + '’s' }}</legend>
        <button v-for="slot in slots" :key="slot" type="button" class="choice" :aria-pressed="form.slot === slot" @click="form.slot = slot">{{ role(slot) }}</button>
      </fieldset>
      <label v-if="kind === 'child' && !other && partners.length">Other parent
        <select v-model="form.coId" name="co">
          <option value="">Not recorded</option>
          <option v-for="p in partners" :key="p.id" :value="p.id">{{ option(p, data.persons) }}</option>
        </select>
      </label>
      <template v-if="kind === 'parent' || kind === 'child'">
        <label class="check"><input v-model="form.adopted" name="adopted" type="checkbox" /> {{ kind === 'child' ? 'Adopted' : 'Adoptive parent' }}</label>
        <label v-if="form.adopted">Adoption date<input v-model="form.adoptedOn" name="adoptedOn" type="date" /></label>
      </template>
      <template v-if="kind === 'spouse'">
        <label>Married<input v-model="form.wedOn" name="wedOn" type="date" /></label>
        <label class="check"><input v-model="form.divorced" name="divorced" type="checkbox" /> Divorced</label>
        <label v-if="form.divorced">Divorce date<input v-model="form.divorcedOn" name="divorcedOn" type="date" /></label>
      </template>
      <template v-if="kind === 'sibling'">
        <label v-for="{ slot, parent } in shared" :key="slot" class="check">
          <input v-model="form.share[slot]" type="checkbox" :name="'share-' + slot" /> Same {{ role(slot).toLowerCase() }}: {{ name(parent) }}
        </label>
      </template>

      <p v-if="why(kind) || error" role="alert">{{ why(kind) || error }}</p>
      <div class="quick-actions">
        <button type="button" class="pill" @click="emit('cancel')">Cancel</button>
        <button class="pill accent" :disabled="!ready || busy">{{ busy ? 'Saving…' : other ? 'Connect' : 'Add' }}</button>
      </div>
    </form>
  </div>
</template>
