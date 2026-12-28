<script setup lang="ts">
import { computed, onMounted, onUnmounted, reactive, ref, watch } from 'vue'
import type { Person } from '../src/types/models'
import { SLOTS, otherSlot, type Edits, type Link, type LinkForm, type Slot } from './edits'
import { name, option, birthName } from './names'
import { useDataStore } from '../src/stores/data'
import { stripHeight } from './mode'

export interface Quick {
  kind: Link
  anchor: Person
  /** An existing person being connected; null when a new person is being added. */
  other: Person | null
  x: number
  y: number
  /** Opened from the Add person button: the relative can be chosen, or left out. */
  pick?: boolean
}
const props = defineProps<{ request: Quick, tools: Edits, busy: boolean, error: string }>()
const emit = defineEmits<{ submit: [kind: Link, anchor: Person, other: Person | null, form: LinkForm], create: [form: LinkForm], cancel: [] }>()
const tools = props.tools
// '' means the new person isn't related to anyone yet.
const anchorId = ref(props.request.anchor.id)
const lone = computed(() => !!props.request.pick && !anchorId.value)
const anchor = computed(() => tools.find(anchorId.value) ?? props.request.anchor)
// Opened from a drag onto someone, the other person is fixed. Otherwise it can be a new person or anyone already recorded.
const data = useDataStore()
const picked = ref(props.request.other?.id ?? '')
const other = computed(() => tools.find(picked.value) ?? null)
const everyone = computed(() => data.persons.filter(p => p.id !== anchor.value.id).sort((a, b) => name(a).localeCompare(name(b))))
const kind = ref<Link>(props.request.kind)
const kinds: [Link, string][] = [['parent', 'Parent'], ['sibling', 'Sibling'], ['spouse', 'Spouse'], ['child', 'Child']]
const form = reactive({ first: '', last: '', maiden: '', born: '', died: '', slot: 'dadId' as Slot, coId: '', adopted: false, adoptedOn: '',
  wedOn: '', divorced: false, divorcedOn: '', share: { dadId: true, momId: true } })
const partners = computed(() => tools.spouses(anchor.value))
watch(partners, list => { form.coId = list.length === 1 ? list[0].id : '' }, { immediate: true })
const co = computed(() => kind.value === 'child' && !other.value ? partners.value.find(p => p.id === form.coId) ?? null : null)
const why = (k: Link) => tools.blocked(k, anchor.value, other.value)
watch(anchor, () => { if (why(kind.value)) kind.value = kinds.find(([k]) => !why(k))?.[0] ?? kind.value })

// Which parent slot this link fills, and whether we have to ask.
const slots = computed<Slot[]>(() => {
  if (kind.value === 'parent') {
    const role = other.value && tools.roleOf(other.value)
    return tools.freeSlots(anchor.value).filter(slot => !role || slot === role)
  }
  if (kind.value !== 'child') return []
  const free = other.value ? tools.freeSlots(other.value) : [...SLOTS]
  const coRole = co.value && tools.roleOf(co.value)
  const role = tools.roleOf(anchor.value) ?? (coRole ? otherSlot(coRole) : null)
  return free.filter(slot => !role || slot === role)
})
watch(slots, list => { if (!list.includes(form.slot) && list.length) form.slot = list[0] }, { immediate: true })
const shared = computed(() => SLOTS.map(slot => ({ slot, parent: tools.find(anchor.value[slot]) }))
  .filter((s): s is { slot: Slot, parent: Person } => !!s.parent && (!other.value || !tools.find(other.value[s.slot]))))
// Names are filled in from the relatives already recorded, until the user types their own.
const typedLast = ref(false), typedMaiden = ref(false)
const family = computed(() => {
  if (lone.value) return ''
  const a = anchor.value, born = birthName(a, data.persons)?.surname ?? a.last_name ?? ''
  if (kind.value === 'sibling' || kind.value === 'parent') return born
  if (kind.value === 'child') return (form.slot === 'dadId' ? a : co.value ?? a).last_name ?? ''
  return ''
})
watch([family, kind], () => {
  if (!typedLast.value) form.last = family.value
  if (!typedMaiden.value) form.maiden = kind.value === 'parent' ? '' : family.value
}, { immediate: true })

// Other life events can be noted while adding someone, instead of opening their folder afterwards.
const EVENTS = ['Baptism', 'Confirmation', 'Graduation', 'Employment', 'Enlist', 'Move', 'Citizenship', 'Retirement', 'Funeral']
const events = reactive<{ type: string, date: string }[]>([])
const okDate = (date: string) => !date || /^\d{4}(-\d{2}(-\d{2})?)?$/.test(date.trim())
const sharing = computed(() => shared.value.filter(s => form.share[s.slot]).map(s => s.slot))
const ready = computed(() => !events.every(e => okDate(e.date)) ? false : lone.value ? !!(form.first.trim() || form.last.trim()) : !why(kind.value) && (!!other.value || !!(form.first.trim() || form.last.trim()))
  && (kind.value !== 'sibling' || sharing.value.length > 0) && (!['parent', 'child'].includes(kind.value) || slots.value.length > 0))
function submit() {
  if (!ready.value || props.busy) return
  const details: LinkForm = { events: other.value ? [] : events.map(e => ({ type: e.type, date: e.date.trim() })), first: form.first, last: form.last, maiden: form.maiden, born: form.born, died: form.died, slot: form.slot, co: co.value,
    adopted: form.adopted, adoptedOn: form.adoptedOn, wedOn: form.wedOn, divorced: form.divorced, divorcedOn: form.divorcedOn, share: sharing.value }
  if (lone.value) emit('create', details)
  else emit('submit', kind.value, anchor.value, other.value, details)
}

const card = ref<HTMLFormElement>()
const place = ref({ left: '0px', top: '0px' })
// Keep the whole form on screen, including when choosing an option makes it taller.
function settle() {
  const el = card.value
  if (!el) return
  place.value = {
    left: Math.max(12, Math.min(props.request.x - el.offsetWidth / 2, window.innerWidth - el.offsetWidth - 12)) + 'px',
    top: Math.max(12 + stripHeight, Math.min(props.request.y + 14, window.innerHeight - el.offsetHeight - 12)) + 'px',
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
      <label v-if="request.pick">Related to
        <select v-model="anchorId" name="anchor">
          <option value="">No one yet</option>
          <option v-for="p in data.persons.slice().sort((a, b) => name(a).localeCompare(name(b)))" :key="p.id" :value="p.id">{{ option(p, data.persons) }}</option>
        </select>
      </label>
      <label v-if="!request.other && !request.pick">Who
        <select v-model="picked" name="who">
          <option value="">A new person</option>
          <option v-for="p in everyone" :key="p.id" :value="p.id">{{ option(p, data.persons) }}</option>
        </select>
      </label>
      <fieldset v-if="!lone">
        <legend>{{ who }} is {{ name(anchor) }}’s</legend>
        <button v-for="[value, label] in kinds" :key="value" type="button" class="choice" :aria-pressed="kind === value"
          :disabled="!!why(value)" :title="why(value)" @click="kind = value">{{ label }}</button>
      </fieldset>
      <template v-if="!other">
        <div class="pair">
          <label>First name<input v-model="form.first" name="first" autocomplete="off" /></label>
          <label>Last name<input v-model="form.last" name="last" autocomplete="off" @input="typedLast = true" /></label>
        </div>
        <div class="pair">
          <label>Maiden name<input v-model="form.maiden" name="maiden" autocomplete="off" @input="typedMaiden = true" /></label>
          <span />
        </div>
        <div class="quick-events">
          <div v-for="(item, i) in events" :key="i" class="quick-event">
            <select v-model="item.type" :name="'event-type-' + i" aria-label="Event"><option v-for="type in EVENTS" :key="type">{{ type }}</option></select>
            <input v-model="item.date" :name="'event-date-' + i" inputmode="numeric" placeholder="Year or YYYY-MM-DD" aria-label="When" :aria-invalid="!okDate(item.date)" />
            <button type="button" class="circle" aria-label="Remove event" @click="events.splice(i, 1)"><i class="mdi mdi-close" /></button>
          </div>
          <div class="quick-event-add">
            <span>Add event</span>
            <button v-for="type in EVENTS.slice(0, 5)" :key="type" type="button" class="chip" @click="events.push({ type, date: '' })">{{ type }}</button>
            <button type="button" class="chip" @click="events.push({ type: EVENTS[5], date: '' })">More…</button>
          </div>
        </div>
        <div class="pair">
          <label>Born<input v-model="form.born" name="born" type="date" /></label>
          <label>Died<input v-model="form.died" name="died" type="date" /></label>
        </div>
      </template>

      <template v-if="!lone">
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
      </template>

      <p v-if="(!lone && why(kind)) || error" role="alert">{{ (!lone && why(kind)) || error }}</p>
      <div class="quick-actions">
        <button type="button" class="pill" @click="emit('cancel')">Cancel</button>
        <button class="pill accent" :disabled="!ready || busy">{{ busy ? 'Saving…' : other ? 'Connect' : 'Add' }}</button>
      </div>
    </form>
  </div>
</template>
