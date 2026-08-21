<template>
  <v-toolbar density="comfortable" class="toolbar-navy">
    <v-toolbar-title>Family Tree</v-toolbar-title>
    <v-spacer />
    <div class="toolbar-field">
      <PersonField
        :model-value="selectedPersonId"
        :persons="persons"
        label="Selected Person"
        @update:model-value="$emit('update:selectedPersonId', $event)"
      />
    </div>
    <v-btn
      icon="mdi-account-plus"
      variant="text"
      title="Create New Person"
      @click="$emit('open-new-person')"
    />
    <v-btn
      icon="mdi-cog"
      variant="text"
      title="User Profile"
      @click="$emit('open-profile')"
    />
    <v-btn
      icon="mdi-logout"
      variant="text"
      title="Logout"
      aria-label="Logout"
      @click="handleLogout"
    />
  </v-toolbar>
</template>

<script setup lang="ts">
import { useRouter } from 'vue-router'
import type { Person } from '../types/models'
import { useAuthStore } from '../stores/auth'
import PersonField from './PersonField.vue'

const router = useRouter()
const authStore = useAuthStore()

defineProps<{
  persons: Person[]
  selectedPersonId: string | null
}>()

defineEmits<{
  'update:selectedPersonId': [value: string | null]
  'open-profile': []
  'open-new-person': []
}>()

async function handleLogout() {
  await authStore.logout()
  await router.push('/login')
}
</script>

<style scoped>
.toolbar-field {
  width: 320px;
}

.toolbar-navy {
  background-color: navy;
  color: #FFFFFF;
}

:deep(.toolbar-navy .v-toolbar-title) {
  color: #FFFFFF;
}

:deep(.toolbar-navy .v-btn) {
  color: #FFFFFF;
}

:deep(.toolbar-navy .v-icon) {
  color: #FFFFFF;
}
</style>
