<script setup lang="ts">
import { ref } from 'vue'
import http from '../src/api/http'
import DateField from './DateField.vue'
import { parseDate } from './dateInput'

const props = defineProps<{ demo: boolean }>()
const emit = defineEmits<{ done: [] }>()
const cards = ref(['First person', 'Father', 'Mother', 'Child 1', 'Child 2'].map(title =>
  ({ title, first_name: '', last_name: '', dob: '' })))
const message = ref('')
const busy = ref(false)
async function start() {
  const people = cards.value.map(({ first_name, last_name, dob }) => ({ first_name, last_name, dob: parseDate(dob) }))
  if (!people[0].first_name && !people[0].last_name) return void (message.value = 'Enter a first or last name for the first person.')
  if (people.some(p => p.dob === null || (p.dob && (p.dob.length !== 10 || !p.first_name && !p.last_name)))) {
    return void (message.value = 'Choose a full birth date and enter a name, or leave the date blank.')
  }
  if (props.demo) return void (message.value = 'Preview complete. No records were saved.')
  busy.value = true
  try {
    await http.post('/family/start', { focus: people[0], parents: people.slice(1, 3), children: people.slice(3) })
    emit('done')
  } catch { message.value = 'Could not start the tree. Refresh to check whether someone else started it.' }
  finally { busy.value = false }
}
</script>
<template>
  <form class="account-page" @submit.prevent="start">
    <h1>Start Family Tree</h1>
    <p>Start with one person. You can add relatives and dates later.</p>
    <div class="cards">
      <fieldset v-for="(card, index) in cards" :key="card.title">
        <legend>{{ card.title }}{{ index ? ' · optional' : '' }}</legend>
        <label>First name<input v-model.trim="card.first_name" maxlength="120" /></label>
        <label>Last name<input v-model.trim="card.last_name" maxlength="120" /></label>
        <label>Birth date<DateField v-model="card.dob" :name="'dob-' + index" full /></label>
      </fieldset>
    </div>
    <p v-if="message" role="status">{{ message }}</p>
    <button class="pill accent" :disabled="busy">{{ demo ? 'Try setup' : 'Start tree' }}</button>
    <button v-if="demo" type="button" class="pill" @click="emit('done')">Back to tree</button>
  </form>
</template>
<style scoped>
.account-page { flex:1; overflow:auto; padding:clamp(18px,4vw,52px); }
.account-page p { margin:14px 0; }
.cards { display:grid; grid-template-columns:repeat(auto-fit,minmax(min(220px,100%),1fr)); gap:14px; margin:24px 0; }
fieldset { background:white; border:none; padding:18px; border-radius:16px; min-width:0; }
legend { float:left; width:100%; font-size:18px; font-weight:650; margin-bottom:12px; }
label { display:block; font-size:14px; margin:8px 0; }
input, :deep(input) { display:block; width:100%; border:1px solid #ccc; border-radius:8px; padding:8px; font-size:16px; }
.pill { margin-right:8px; }
</style>
