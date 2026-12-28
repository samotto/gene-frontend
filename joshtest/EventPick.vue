<script setup lang="ts">
import { computed, nextTick, ref, useId, watch } from 'vue'
import type { Event } from '../src/types/models'
import { EMOJI, emojiIn, findType, listed, ownTypes, search, suggestEmoji, type Choice, type Row } from './eventTypes'
import { useSearchPanel } from './searchPanel'

// The one way to choose what an event is: the same search box as choosing a person, with the family's
// own types first. Anything it doesn't have can be added with a name and an emoji.
defineOptions({ inheritAttrs: false })
const props = defineProps<{
  /** Events whose types the family can use again. */
  events: Event[]
  /** Types that are recorded another way here, and how. They can be found but not chosen. */
  elsewhere?: Record<string, string>
}>()
const chosen = defineModel<Choice>({ required: true })
const list = useId()
const button = ref<HTMLButtonElement>()
const input = ref<HTMLInputElement>()
const panel = ref<HTMLElement>()
const text = ref('')
const at = ref(-1)
const { on, box, show, close } = useSearchPanel(button, input)

const own = computed(() => on.value ? ownTypes(props.events) : [])
const where = (row: Row) => props.elsewhere?.[row.choice.type] ?? ''
const groups = computed((): [string, Row[]][] => !on.value ? [] : text.value.trim() ? [['', search(text.value, own.value)]]
  : listed(own.value).map(([title, rows]): [string, Row[]] => [title, rows.filter(row => !where(row))]).filter(([, rows]) => rows.length))
/** Words that don't already name something can become a type of the family's own. */
const fresh = computed(() => { const words = text.value.trim().replace(/\s+/g, ' '); return words && !findType(words, own.value) ? words : '' })
const rows = computed<(Row | null)[]>(() => [...groups.value.flatMap(([, list]) => list), ...(fresh.value || !text.value.trim() ? [null] : [])])
const index = computed(() => new Map(rows.value.map((row, i) => [row, i])))
const isChosen = (row: Row) => row.choice.type === chosen.value.type && row.choice.called === chosen.value.called
// Enter takes the best match, but only once something has been typed.
watch(text, now => { at.value = now.trim() && rows.value.length ? Math.max(0, rows.value.findIndex(row => !row || !where(row))) : -1; panel.value?.querySelector('ul')?.scrollTo(0, 0) })

function open() {
  text.value = ''
  at.value = -1
  making.value = false
  show()
}
function choose(row: Row | null) {
  if (!row) return make()
  if (where(row)) return
  take(row.choice)
}
function take(choice: Choice) { chosen.value = { ...choice }; close() }
function keys(event: KeyboardEvent) {
  if (event.isComposing) return
  const n = rows.value.length
  if (event.key === 'ArrowDown' && n) at.value = (at.value + 1) % n
  else if (event.key === 'ArrowUp' && n) at.value = (at.value <= 0 ? n : at.value) - 1
  else if (event.key === 'Enter') { const row = rows.value[at.value]; if (row !== undefined) choose(row) }
  else if (event.key === 'Escape' || event.key === 'Tab') close()
  else return
  event.preventDefault()
  event.stopPropagation()
  if (event.key.startsWith('Arrow')) nextTick(() => panel.value?.querySelector('.on')?.scrollIntoView({ block: 'nearest' }))
}

// ---- Adding one of the family's own ----
const making = ref(false)
const title = ref('')
const emoji = ref('')
const picked = ref(false)
const find = ref('')
const quiet = ref(false)
const nameField = ref<HTMLInputElement>()
function make() {
  title.value = fresh.value.charAt(0).toUpperCase() + fresh.value.slice(1)
  quiet.value = false
  find.value = ''
  picked.value = false
  making.value = true
  nextTick(() => nameField.value?.focus({ preventScroll: true }))
}
// Until someone chooses an emoji, it follows the name: "Fishing trip" starts with a fishing rod.
watch([title, making], () => { if (making.value && !picked.value) emoji.value = suggestEmoji(title.value)[0] ?? EMOJI[0][0] })
const choices = computed(() => {
  const wanted = find.value.trim()
  if (wanted && !emojiIn(wanted)) return suggestEmoji(wanted)
  return [...new Set([...suggestEmoji(title.value), ...EMOJI.map(([e]) => e)])]
})
watch(find, now => { const typed = emojiIn(now); if (typed) pick(typed) })
function pick(e: string) { emoji.value = e; picked.value = true }
const same = computed(() => making.value && title.value.trim() ? findType(title.value, own.value) : undefined)
const barred = computed(() => same.value ? props.elsewhere?.[same.value.type] ?? '' : '')
function add() {
  const type = title.value.trim().replace(/\s+/g, ' ')
  if (!type || barred.value) return
  take(same.value ?? { type, emoji: emoji.value, ...(quiet.value ? { quiet: true } : {}) })
}
function back() { making.value = false; nextTick(() => input.value?.focus({ preventScroll: true })) }
</script>

<template>
  <button ref="button" type="button" v-bind="$attrs" aria-haspopup="listbox" :aria-expanded="on" @click="open"><slot /></button>
  <Teleport to="body">
    <div v-if="on" class="who-back" @click.self="close">
      <div ref="panel" class="who-panel what-panel" :style="box">
        <template v-if="!making">
          <label class="who-search"><i class="mdi mdi-magnify" aria-hidden="true" /><input ref="input" v-model="text" type="text" role="combobox" aria-label="Search events" placeholder="What happened?"
            autocomplete="off" autocorrect="off" spellcheck="false" enterkeyhint="done" aria-expanded="true" aria-autocomplete="list" :aria-controls="list" :aria-activedescendant="at >= 0 ? list + '-' + at : undefined" @keydown="keys" />
            <button type="button" aria-label="Close search" @click="close"><i class="mdi mdi-close" /></button></label>
          <ul :id="list" role="listbox" aria-label="Events" @mousedown.prevent>
            <template v-for="[group, list_] in groups" :key="group">
              <li v-if="group" class="head" role="presentation">{{ group }}</li>
              <li v-for="row in list_" :id="list + '-' + index.get(row)" :key="row.key" role="option" :aria-selected="isChosen(row)" :aria-disabled="!!where(row)" :class="{ on: index.get(row) === at, far: where(row) }" @click="choose(row)">
                <b aria-hidden="true"><template v-if="row.emoji">{{ row.emoji }}</template><i v-else class="mdi" :class="row.icon" /></b>
                <span><strong>{{ row.title }}</strong><small v-if="where(row) || row.hint">{{ where(row) || row.hint }}</small></span>
                <i v-if="isChosen(row)" class="mdi mdi-check" aria-hidden="true" />
              </li>
            </template>
          </ul>
          <button v-if="fresh || !text.trim()" :id="list + '-' + (rows.length - 1)" type="button" class="what-new" :class="{ on: at === rows.length - 1 }" @mousedown.prevent @click="make"><i class="mdi mdi-plus" aria-hidden="true" /><span>{{ fresh ? `Add “${fresh}” as your own` : 'Add your own' }}</span></button>
        </template>
        <form v-else class="what-make" aria-label="Add your own event" @submit.prevent="add" @keydown.esc.prevent.stop="back">
          <header><button type="button" aria-label="Back to the list" @click="back"><i class="mdi mdi-arrow-left" /></button><b aria-hidden="true">{{ emoji }}</b>
            <input ref="nameField" v-model="title" name="own-name" aria-label="Name" placeholder="Name this event" maxlength="60" autocomplete="off" enterkeyhint="done" /></header>
          <input v-model="find" name="own-emoji" aria-label="Find an emoji" placeholder="Find an emoji, or type one" autocomplete="off" @keydown.enter.prevent />
          <div class="what-grid" role="group" aria-label="Emoji">
            <button v-for="e in choices" :key="e" type="button" :aria-pressed="e === emoji" @click="pick(e)">{{ e }}</button>
            <p v-if="!choices.length">None here for that. You can type any emoji from your keyboard.</p>
          </div>
          <p v-if="same" role="status">{{ barred ? `${same.type} is already here. ${barred}.` : `“${same.called ?? same.type}” is already here, so that one will be used.` }}</p>
          <label v-else class="check"><input v-model="quiet" name="own-quiet" type="checkbox" /> Keep this off the New page, for anything private or sad</label>
          <button class="pill accent" :disabled="!title.trim() || !!barred">{{ same ? 'Use it' : 'Add' }}</button>
        </form>
      </div>
    </div>
  </Teleport>
</template>
