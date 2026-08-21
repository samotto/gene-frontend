<template>
  <v-select
    density="compact"
    :variant="variant"
    :model-value="modelValue || ''"
    :items="items"
    item-title="label"
    item-value="id"
    :label="label"
    @update:model-value="$emit('update:modelValue', $event || null)"
  />
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { Person } from '../types/models'
import { comparePeopleByListName, formatPersonListName } from '../utils/person'

type FieldVariant = 'outlined' | 'plain' | 'filled' | 'solo' | 'solo-filled' | 'solo-inverted' | 'underlined'

const props = defineProps<{
  modelValue: string | null | undefined
  persons: Person[]
  label?: string
  variant?: FieldVariant
}>()

defineEmits<{
  'update:modelValue': [value: string | null]
}>()

const items = computed(() => {
  const people = [...props.persons].sort(comparePeopleByListName).map((person) => ({
    id: person.id,
    label: formatPersonListName(person),
  }))
  return [{ id: '', label: '— none —' }, ...people]
})
</script>
