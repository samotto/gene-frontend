<template>
  <div class="generation-bg h-100 d-flex ga-2 pa-2 overflow-hidden">
    <div class="col-list">
      <PersonList title="Cousins" :people="cousins" @select="$emit('select', $event)" />
    </div>

    <div class="col-grid">
      <v-row dense class="ma-0 compact-row">
        <v-col v-for="person in siblings" :key="person.id" cols="12" md="6">
          <PersonCard :person="person" @select="$emit('select', $event)" />
        </v-col>
      </v-row>
    </div>

    <div class="col-main">
      <MainPersonCard v-if="currentPerson" :person="currentPerson" @open="$emit('open-person', $event)" />
      <div v-else class="empty-generation">-</div>
    </div>

    <div class="col-grid">
      <v-row dense class="ma-0 compact-row">
        <v-col v-for="person in spouses" :key="person.id" cols="12" md="6">
          <PersonCard
            :person="person"
            :marriage-date="marriageDateForSpouse(person.id)"
            @select="$emit('select', $event)"
          />
        </v-col>
      </v-row>
    </div>

    <div class="col-list">
      <PersonList
        title="Bro/Sis In-Laws"
        :people="broSisInLaws"
        @select="$emit('select', $event)"
      />
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { Event, Person } from '../types/models'
import { createFamilyUtils } from '../utils/family'
import MainPersonCard from './MainPersonCard.vue'
import PersonCard from './PersonCard.vue'
import PersonList from './PersonList.vue'

const props = defineProps<{
  persons: Person[]
  events: Event[]
  selectedPersonId: string | null
}>()

defineEmits<{
  select: [id: string]
  'open-person': [id: string]
}>()

const family = computed(() => createFamilyUtils(props.persons, props.events))

const currentPerson = computed(() => {
  if (!props.selectedPersonId) return undefined
  return family.value.getPerson(props.selectedPersonId)
})

const siblings = computed(() => {
  if (!props.selectedPersonId) return []
  return family.value.getSiblings(props.selectedPersonId)
})

const spouses = computed(() => {
  if (!props.selectedPersonId) return []
  return family.value.getSpouses(props.selectedPersonId)
})

const cousins = computed(() => {
  if (!props.selectedPersonId) return []
  return family.value.getCousins(props.selectedPersonId)
})

const broSisInLaws = computed(() => {
  if (!props.selectedPersonId) return []
  return family.value.getBroSisInLaws(props.selectedPersonId)
})

function marriageDateForSpouse(spouseId: string): string | null {
  if (!props.selectedPersonId) {
    return null
  }

  const event = props.events.find(
    (item) =>
      item.type === 'Marriage' &&
      ((item.pId === props.selectedPersonId && item.oId === spouseId) ||
        (item.oId === props.selectedPersonId && item.pId === spouseId)),
  )

  return event?.date ?? null
}
</script>

<style scoped>
.col-list {
  flex: 0 0 165px;
  width: 165px;
}

.col-grid {
  flex: 1.5;
  min-width: 0;
  overflow-y: auto;
  overflow-x: hidden;
}

.col-main {
  flex: 1.3;
  min-width: 0;
}

.empty-generation {
  height: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 1.2rem;
  font-weight: 500;
}

.generation-bg {
  background-color: #CCCCCC;
}

.compact-row :deep(.v-col) {
  padding: 0;
}
</style>
