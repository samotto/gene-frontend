<script setup lang="ts">
import { computed, ref } from 'vue'
import { dateChoices, dateLabel } from './dateInput'

const props = defineProps<{ name: string, label?: string, full?: boolean, placeholder?: string, inline?: boolean }>()
const value = defineModel<string>({ required: true })
const choices = computed(() => dateChoices(value.value))
const invalid = computed(() => choices.value.length !== 1 || (props.full && !!value.value.trim() && choices.value[0]?.length !== 10))
const field = ref<HTMLInputElement>()
function choose(iso: string) {
  value.value = iso
  field.value?.focus({ preventScroll: true })
}
</script>

<template>
  <span class="date-field" :class="{ 'inline-date': inline }">
    <input ref="field" v-model="value" :name="name" :data-name="name" :aria-label="label" :aria-invalid="invalid"
      :placeholder="placeholder || (full ? 'Jun 11, 1967' : 'Year or date')" autocomplete="off" spellcheck="false" />
    <span v-if="choices.length > 1" class="date-options" role="group" aria-label="Which date did you mean?">
      <span>Which date?</span>
      <button v-for="iso in choices" :key="iso" type="button" @click.stop="choose(iso)">{{ dateLabel(iso) }}</button>
    </span>
    <small v-else-if="invalid && value.trim()" class="date-error">{{ full ? 'Enter a full date' : 'Check the date' }}</small>
  </span>
</template>
