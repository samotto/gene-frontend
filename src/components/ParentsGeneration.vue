<template>
  <div class="generation-bg h-100 d-flex ga-2 pa-2 overflow-hidden">
    <div class="column-side">
      <PersonList title="Uncles & Aunts" :people="unclesAunts" @select="$emit('select', $event)" />
    </div>
    <div class="column-center">
      <v-row dense class="ma-0 compact-row">
        <v-col v-for="person in parents" :key="person.id" cols="12" md="6">
          <PersonCard :person="person" @select="$emit('select', $event)" />
        </v-col>
      </v-row>
    </div>
    <div class="column-side">
      <PersonList
        title="Parent In-Laws"
        :people="parentInLaws"
        @select="$emit('select', $event)"
      />
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { Event, Person } from '../types/models'
import { createFamilyUtils } from '../utils/family'
import PersonCard from './PersonCard.vue'
import PersonList from './PersonList.vue'

const props = defineProps<{
  persons: Person[]
  events: Event[]
  selectedPersonId: string | null
}>()

defineEmits<{
  select: [id: string]
}>()

const family = computed(() => createFamilyUtils(props.persons, props.events))

const parents = computed(() => {
  if (!props.selectedPersonId) return []
  return family.value.getParents(props.selectedPersonId)
})

const unclesAunts = computed(() => {
  if (!props.selectedPersonId) return []
  return family.value.getUnclesAunts(props.selectedPersonId)
})

const parentInLaws = computed(() => {
  if (!props.selectedPersonId) return []
  return family.value.getParentInLaws(props.selectedPersonId)
})
</script>

<style scoped>
.column-side {
  flex: 0 0 165px;
  width: 165px;
}

.column-center {
  flex: 2;
  min-width: 0;
  overflow-y: auto;
  overflow-x: hidden;
}

.generation-bg {
  background-color: #DDDDDD;
}

.compact-row :deep(.v-col) {
  padding: 0;
}
</style>
