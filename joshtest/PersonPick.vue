<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, useId, watch } from 'vue'
import { useDataStore } from '../src/stores/data'
import type { Person } from '../src/types/models'
import Avatar from './Avatar.vue'
import { closeness, matches } from './kin'
import { stripHeight } from './mode'
import { birthName, name, tell } from './names'

// The one way to choose a person: a button that turns into a search box, with the closest
// relatives of `near` already listed under it. What the button looks like is up to the page.
defineOptions({ inheritAttrs: false })
const props = defineProps<{
  /** Whose relatives come first. */
  near?: Person
  /** People who can't be chosen, by id. */
  except?: string[]
  /** What choosing nobody is called. Left out when somebody has to be chosen. */
  none?: string
  /** Why someone can't be linked, if so. They are listed last, with the reason. */
  why?: (person: Person) => string
}>()
const chosen = defineModel<string>({ default: '' })
const data = useDataStore()
const list = useId()
const button = ref<HTMLButtonElement>()
const input = ref<HTMLInputElement>()
const panel = ref<HTMLElement>()
const on = ref(false)
const text = ref('')
const at = ref(-1)
const box = ref<Record<string, string>>({})

const everyone = computed(() => {
  if (!on.value) return []
  const near = props.near && closeness(props.near, data.persons, data.events)
  return data.persons.filter(p => !props.except?.includes(p.id)).map(person => {
    const kin = near?.get(person.id), why = props.why?.(person) ?? ''
    return { person, why, kin: kin?.label ?? '', cost: (kin?.cost ?? 1000) + (why ? 10000 : 0), hint: [why || kin?.label, tell(person, data.persons)].filter(Boolean).join(' · ') }
  }).sort((a, b) => a.cost - b.cost || a.kin.localeCompare(b.kin) || name(a.person).localeCompare(name(b.person)))
})
const found = computed(() => {
  if (!text.value.trim()) return everyone.value
  const fits = everyone.value.map(row => ({ row, fit: matches(text.value, row.person, data.persons) })).filter(x => x.fit)
  return fits.sort((a, b) => b.fit - a.fit).map(x => x.row)
})
/** The rows as they are listed: the "nobody" choice first, while nothing is typed. */
const rows = computed(() => [...(props.none && !text.value.trim() ? [null] : []), ...found.value])
// Enter takes the best match, but only once something has been typed.
watch(text, now => { at.value = now.trim() && found.value.length ? 0 : -1; panel.value?.querySelector('ul')?.scrollTo(0, 0) })

function settle() {
  const view = window.visualViewport, high = view?.height ?? innerHeight, top = view?.offsetTop ?? 0
  // On a phone it fills the space above the keyboard. Elsewhere it opens where the button is.
  if (innerWidth <= 740) return void (box.value = { left: '8px', right: '8px', top: top + 8 + stripHeight + 'px', maxHeight: high - 16 - stripHeight + 'px' })
  const from = button.value!.getBoundingClientRect(), width = Math.max(340, Math.min(from.width, 460))
  // Near the bottom of the screen it starts a little higher, so there is always room for a few names. The box itself never moves while typing.
  const y = Math.max(top + 12 + stripHeight, Math.min(from.top, top + high - 342))
  box.value = { left: Math.max(12, Math.min(from.left, innerWidth - width - 12)) + 'px', width: width + 'px', top: y + 'px', maxHeight: Math.min(430, top + high - 12 - y) + 'px' }
}
function open() {
  text.value = ''
  at.value = -1
  on.value = true
  settle()
  addEventListener('resize', settle)
  window.visualViewport?.addEventListener('resize', settle)
  window.visualViewport?.addEventListener('scroll', settle)
  nextTick(() => input.value?.focus({ preventScroll: true }))
}
function stop() {
  on.value = false
  removeEventListener('resize', settle)
  window.visualViewport?.removeEventListener('resize', settle)
  window.visualViewport?.removeEventListener('scroll', settle)
}
function close() { stop(); nextTick(() => button.value?.focus({ preventScroll: true })) }
onBeforeUnmount(stop)
function choose(person: Person | null) { chosen.value = person?.id ?? ''; close() }
function keys(event: KeyboardEvent) {
  if (event.isComposing) return
  const n = rows.value.length
  if (event.key === 'ArrowDown' && n) at.value = (at.value + 1) % n
  else if (event.key === 'ArrowUp' && n) at.value = (at.value <= 0 ? n : at.value) - 1
  else if (event.key === 'Enter') { const row = rows.value[at.value]; if (row !== undefined) choose(row && row.person) }
  else if (event.key === 'Escape' || event.key === 'Tab') close()
  else return
  event.preventDefault()
  event.stopPropagation()
  if (event.key.startsWith('Arrow')) nextTick(() => panel.value?.querySelector('.on')?.scrollIntoView({ block: 'nearest' }))
}
</script>

<template>
  <button ref="button" type="button" v-bind="$attrs" aria-haspopup="listbox" :aria-expanded="on" @click="open"><slot /></button>
  <Teleport to="body">
    <div v-if="on" class="who-back" @click.self="close">
      <div ref="panel" class="who-panel" :style="box">
        <label class="who-search"><i class="mdi mdi-magnify" aria-hidden="true" /><input ref="input" v-model="text" type="text" role="combobox" aria-label="Search by name" placeholder="Search by name"
          autocomplete="off" autocorrect="off" spellcheck="false" enterkeyhint="done" aria-expanded="true" aria-autocomplete="list" :aria-controls="list" :aria-activedescendant="at >= 0 ? list + '-' + at : undefined" @keydown="keys" />
          <button type="button" aria-label="Close search" @click="close"><i class="mdi mdi-close" /></button></label>
        <ul :id="list" role="listbox" aria-label="People" @mousedown.prevent>
          <li v-for="(row, i) in rows" :id="list + '-' + i" :key="row?.person.id ?? 'none'" role="option" :aria-selected="(row?.person.id ?? '') === chosen" :class="{ on: i === at, none: !row, far: row?.why }" @click="choose(row && row.person)">
            <template v-if="row"><Avatar :person="row.person" /><span><strong>{{ name(row.person) }}<em v-if="birthName(row.person, data.persons)"> née {{ birthName(row.person, data.persons)!.surname }}</em></strong><small v-if="row.hint">{{ row.hint }}</small></span></template>
            <span v-else>{{ none }}</span>
            <i v-if="chosen && row?.person.id === chosen" class="mdi mdi-check" aria-hidden="true" />
          </li>
        </ul>
        <p v-if="!rows.length" role="status">No one called “{{ text.trim() }}” is in the tree.</p>
      </div>
    </div>
  </Teleport>
</template>
