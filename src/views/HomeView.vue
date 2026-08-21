<template>
  <div class="persons-layout">
    <Toolbar
      class="toolbar-row"
      :persons="dataStore.persons"
      :selected-person-id="dataStore.selectedPersonId"
      @update:selected-person-id="setPrimaryPerson"
      @open-profile="showUserProfile = true"
      @open-new-person="openNewPerson"
    />

    <div class="generation-row">
      <GrandParentsGeneration
        :key="`grandparents-${refreshKey}`"
        :persons="dataStore.persons"
        :events="dataStore.events"
        :selected-person-id="dataStore.selectedPersonId"
        @select="setPrimaryPerson"
      />
    </div>

    <div class="generation-row">
      <ParentsGeneration
        :key="`parents-${refreshKey}`"
        :persons="dataStore.persons"
        :events="dataStore.events"
        :selected-person-id="dataStore.selectedPersonId"
        @select="setPrimaryPerson"
      />
    </div>

    <div class="generation-row">
      <CurrentGeneration
        :key="`current-${refreshKey}`"
        :persons="dataStore.persons"
        :events="dataStore.events"
        :selected-person-id="dataStore.selectedPersonId"
        @select="setPrimaryPerson"
        @open-person="openPerson"
      />
    </div>

    <div class="generation-row">
      <KidsGeneration
        :key="`kids-${refreshKey}`"
        :persons="dataStore.persons"
        :events="dataStore.events"
        :selected-person-id="dataStore.selectedPersonId"
        @select="setPrimaryPerson"
      />
    </div>

    <div class="generation-row">
      <GrandChildrenGeneration
        :key="`grandchildren-${refreshKey}`"
        :persons="dataStore.persons"
        :events="dataStore.events"
        :selected-person-id="dataStore.selectedPersonId"
        @select="setPrimaryPerson"
      />
    </div>

    <PersonView v-model="showPersonView" :person-id="editingPersonId" />
    <UserProfileView v-model="showUserProfile" />

  </div>
</template>

<script setup lang="ts">
import { nextTick, onMounted, ref } from 'vue'
import CurrentGeneration from '../components/CurrentGeneration.vue'
import GrandChildrenGeneration from '../components/GrandChildrenGeneration.vue'
import GrandParentsGeneration from '../components/GrandParentsGeneration.vue'
import KidsGeneration from '../components/KidsGeneration.vue'
import ParentsGeneration from '../components/ParentsGeneration.vue'
import Toolbar from '../components/Toolbar.vue'
import { useDataStore } from '../stores/data'
import PersonView from './PersonView.vue'
import UserProfileView from './UserProfileView.vue'

const dataStore = useDataStore()
const showPersonView = ref(false)
const showUserProfile = ref(false)
const editingPersonId = ref<string | null>(null)
const refreshKey = ref(0)

onMounted(async () => {
  await dataStore.loadAllData()
})

function openNewPerson() {
  editingPersonId.value = null
  showPersonView.value = true
}

function openPerson(id: string) {
  editingPersonId.value = id
  showPersonView.value = true
}

async function setPrimaryPerson(id: string | null) {
  if (!id) {
    return
  }
  dataStore.setSelectedPersonId(id)
  refreshKey.value += 1
  await nextTick()
}
</script>

<style scoped>
.persons-layout {
  height: 100vh;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

.toolbar-row {
  flex: 0 0 auto;
}

.generation-row {
  flex: 1 1 0;
  min-height: 0;
  border-top: 1px solid rgba(var(--v-border-color), var(--v-border-opacity));
}
</style>
