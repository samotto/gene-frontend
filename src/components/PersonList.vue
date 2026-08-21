<template>
  <v-card variant="outlined" class="person-list-card h-100 d-flex flex-column">
    <div v-if="title" class="person-list-title">{{ title }}</div>
    <div class="my-list">
      <div
        v-for="person in sortedPeople"
        :key="person.id"
        class="my-list-item"
        role="button"
        tabindex="0"
        @click="$emit('select', person.id)"
        @keydown.enter.prevent="$emit('select', person.id)"
        @keydown.space.prevent="$emit('select', person.id)"
      >
        {{ personLabel(person) }}
      </div>
    </div>
  </v-card>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { Person } from '../types/models'
import { comparePeopleByListName, formatPersonListName } from '../utils/person'

const props = defineProps<{
  title?: string
  people: Person[]
}>()

defineEmits<{
  select: [id: string]
}>()

const sortedPeople = computed(() => [...props.people].sort(comparePeopleByListName))

function personLabel(person: Person): string {
  return formatPersonListName(person)
}
</script>

<style scoped>
.person-list-card {
  width: 100%;
}

.person-list-title {
  background-color: navy;
  color: #FFFFFF;
  font-size: 0.72rem;
  font-weight: 600;
  padding: 2px 3px;
}

.my-list {
  flex: 1 1 auto;
  min-height: 0;
  overflow-y: auto;
  overflow-x: hidden;
  padding: 2px 0;
  background-color: #FFFFFF;
}

.my-list-item {
  padding: 1px 4px;
  font-size: 0.76rem;
  line-height: 1;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  cursor: pointer;
}

.my-list-item:hover {
  background-color: #FFFDE7;
}

.my-list-item:focus-visible {
  outline: 1px solid navy;
  outline-offset: -1px;
  background-color: #FFFDE7;
}
</style>
