<template>
  <v-card variant="outlined" class="person-card mx-auto" @click="$emit('select', person.id)">
    <div class="person-card-content">
      <div class="line">{{ fullName }}</div>
      <div class="line">{{ dateLine }}</div>
      <div v-if="marriageLine" class="line">{{ marriageLine }}</div>
    </div>
  </v-card>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { Person } from '../types/models'

const props = defineProps<{
  person: Person
  marriageDate?: string | null
}>()

defineEmits<{
  select: [id: string]
}>()

const fullName = computed(() => {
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

const marriageLine = computed(() => {
  const marriageDate = props.marriageDate?.trim()
  return marriageDate ? `M: ${marriageDate}` : ''
})
</script>

<style scoped>
.person-card {
  cursor: pointer;
  width: 165px;
  min-width: 165px;
  max-width: 165px;
  min-height: 42px;
  background-color: #FFFFFF;
}

.person-card:hover {
  background-color: #FFFDE7;
}

.person-card-content {
  padding: 4px 6px;
}

.line {
  font-size: 0.74rem;
  line-height: 1.1;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
</style>
