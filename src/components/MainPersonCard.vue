<template>
  <v-card class="main-person-card h-100" variant="outlined" @click="handleOpenPerson">
    <div class="main-person-card-content">
      <div class="line name-line">{{ displayName }}</div>
      <div class="line">{{ dateLine }}</div>
    </div>
  </v-card>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { Person } from '../types/models'

const props = defineProps<{
  person: Person
}>()

const emit = defineEmits<{
  open: [id: string]
}>()

const displayName = computed(() => {
  const first = props.person.first_name ?? ''
  const middle = props.person.middle_name ?? ''
  const nickname = props.person.nickname ?? ''
  const last = props.person.last_name ?? ''
  const nicknamePart = nickname ? `'${nickname}'` : ''
  return [first, middle, nicknamePart, last].filter(Boolean).join(' ') || '(Unnamed Person)'
})

function parseIsoDate(input?: string): Date | null {
  const value = input?.trim()
  if (!value) {
    return null
  }

  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value)
  if (!match) {
    return null
  }

  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])
  const date = new Date(Date.UTC(year, month - 1, day))

  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    return null
  }

  return date
}

function calculateAge(birthIso?: string, endIso?: string): number | null {
  const birthDate = parseIsoDate(birthIso)
  if (!birthDate) {
    return null
  }

  const endDate = parseIsoDate(endIso) ?? new Date()
  let age = endDate.getUTCFullYear() - birthDate.getUTCFullYear()
  const endMonth = endDate.getUTCMonth()
  const birthMonth = birthDate.getUTCMonth()
  const endDay = endDate.getUTCDate()
  const birthDay = birthDate.getUTCDate()

  if (endMonth < birthMonth || (endMonth === birthMonth && endDay < birthDay)) {
    age -= 1
  }

  return age >= 0 ? age : null
}

const dateLine = computed(() => {
  const birth = (props.person.dob as string | undefined)?.trim() || '?'
  const death = (props.person.dod as string | undefined)?.trim()
  const age = calculateAge(props.person.dob as string | undefined, death)
  const baseLine = death ? `${birth} - ${death}` : birth
  return age === null ? baseLine : `${baseLine} (${age})`
})

function handleOpenPerson() {
  emit('open', props.person.id)
}
</script>

<style scoped>
.main-person-card {
  min-height: 82px;
  width: 75%;
  margin: 0 auto;
  cursor: pointer;
  background-color: #FFFFFF;
  color: #111111;
  border: 2px solid navy;
}

.main-person-card:hover {
  background-color: #FFFDE7;
}

.main-person-card-content {
  padding: 6px 8px;
}

.line {
  font-size: 0.8rem;
  font-weight: 700;
  line-height: 1.2;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.name-line {
  background-color: navy;
  color: #FFFFFF;
  margin: -6px -8px 4px;
  padding: 4px 8px;
}

</style>
