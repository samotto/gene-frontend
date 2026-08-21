<template>
  <v-card variant="text" class="generation-bg h-100 pa-2 overflow-y-auto overflow-x-hidden">
    <div class="generation-title">Grandchildren</div>
    <v-row dense class="ma-0 justify-center compact-row">
      <v-col v-for="person in grandChildren" :key="person.id" cols="12" md="3">
        <PersonCard :person="person" @select="$emit('select', $event)" />
      </v-col>
      <v-col v-if="grandChildren.length === 0" cols="12" class="empty-generation">
        -
      </v-col>
    </v-row>
  </v-card>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { Event, Person } from '../types/models'
import { createFamilyUtils } from '../utils/family'
import PersonCard from './PersonCard.vue'

const props = defineProps<{
  persons: Person[]
  events: Event[]
  selectedPersonId: string | null
}>()

defineEmits<{
  select: [id: string]
}>()

const grandChildren = computed(() => {
  if (!props.selectedPersonId) {
    return []
  }
  const family = createFamilyUtils(props.persons, props.events)
  return family.getGrandChildren(props.selectedPersonId)
})
</script>

<style scoped>
.generation-bg {
  background-color: #EEEEEE;
}

.generation-title {
  font-size: 0.68rem;
  font-weight: 600;
  line-height: 1;
  margin-bottom: 4px;
  text-transform: uppercase;
}

.empty-generation {
  min-height: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 1.2rem;
  font-weight: 500;
}

.compact-row :deep(.v-col) {
  padding: 0;
}
</style>
