<template>
  <div class="generation-bg h-100 d-flex ga-2 pa-2 overflow-hidden">
    <div class="column-side">
      <PersonList
        title="Nephews/Nieces"
        :people="nephewsNieces"
        @select="$emit('select', $event)"
      />
    </div>

    <div class="column-center">
      <div class="children-wrap">
        <PersonCard
          v-for="person in children"
          :key="person.id"
          :person="person"
          @select="$emit('select', $event)"
        />
      </div>
    </div>

    <div class="column-side">
      <PersonList
        title="Son/Daughter In Laws"
        :people="sonDaughterInLaws"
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

const children = computed(() => {
  if (!props.selectedPersonId) return []
  return family.value.getChildren(props.selectedPersonId, undefined, true)
})

const nephewsNieces = computed(() => {
  if (!props.selectedPersonId) return []
  return family.value.getNephewsNieces(props.selectedPersonId)
})

const sonDaughterInLaws = computed(() => {
  if (!props.selectedPersonId) return []
  return family.value.getSonDaughterInLaws(props.selectedPersonId)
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

.children-wrap {
  display: flex;
  flex-wrap: wrap;
  gap: 1px;
  align-content: flex-start;
}

.generation-bg {
  background-color: #DDDDDD;
}

</style>
