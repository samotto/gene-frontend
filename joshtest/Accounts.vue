<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { isAxiosError } from 'axios'
import type { AuthUser } from '../src/api/auth'
import http from '../src/api/http'
const props = defineProps<{ account: AuthUser, demo: boolean, profile: boolean }>()
const emit = defineEmits<{ close: [], start: [], hq: [] }>()
const admin = ref(props.account.role === 'Admin')
const roles = computed(() => admin.value ? ['Admin', 'Owner'] : ['Editor', 'Viewer', 'Contributor'])
const role = ref(admin.value ? 'Owner' : 'Viewer')
const email = ref(props.profile ? props.account.email : '')
const name = ref(props.profile ? props.account.name : '')
const password = ref('')
const confirm = ref('')
const message = ref('')
const busy = ref(false)
const rows = ref<(AuthUser & { needs_setup?: boolean })[]>([])
const stats = ref<Record<string, number>>({})
const title = computed(() => props.profile ? 'Profile and password' : admin.value ? 'Administration' : 'Family users')
const path = computed(() => admin.value ? '/users' : '/viewers')
async function load() {
  message.value = ''
  role.value = admin.value ? 'Owner' : 'Viewer'
  if (props.profile) return
  if (props.demo) {
    rows.value = admin.value ? [{ ...props.account, role: 'Owner' }, { id: 1, name: 'Site admin', email: 'admin@gene.invalid', role: 'Admin', owner: null }] :
      [{ id: 2, name: 'Family editor', email: 'editor@gene.invalid', role: 'Editor', owner: props.account.email }]
    stats.value = { Users: 2, Admin: 1, Owner: 1, Editor: 0, Viewer: 0, Trees: 1, People: 122, Events: 45, Locations: 9, Attachments: 0 }
    return
  }
  try {
    rows.value = (await http.get(path.value)).data
    if (admin.value) stats.value = (await http.get('/users/stats')).data
  } catch { message.value = 'Could not load accounts. Please sign in again.' }
}
watch(admin, load, { immediate: true })
async function submit() {
  if (props.profile && password.value !== confirm.value) return void (message.value = 'Passwords do not match.')
  if (props.demo) {
    if (rows.value.some(row => row.email.toLowerCase() === email.value.toLowerCase())) return void (message.value = 'This email already has an account.')
    rows.value.push({ id: Date.now(), name: name.value || email.value.split('@')[0], email: email.value, role: role.value as AuthUser['role'], owner: admin.value ? null : props.account.email, needs_setup: true })
    if (admin.value) { stats.value.Users++; stats.value[role.value]++; if (role.value === 'Owner') stats.value.Trees++ }
    message.value = 'Preview only. No email sent.'
    email.value = name.value = ''
    return
  }
  busy.value = true
  try {
    if (props.profile) {
      await http.put('/users/me', { email: email.value, name: name.value })
      if (password.value) await http.post('/users/me/password', { new_password: password.value })
      location.reload()
    } else {
      await http.post(admin.value ? '/users' : '/viewers/invite', { email: email.value, name: name.value, role: role.value })
      email.value = name.value = ''
      await load()
      message.value = 'Setup email sent.'
    }
  } catch (err) { message.value = isAxiosError(err) && err.response?.status === 409 ? 'That account already exists.' : 'Could not complete the request. Check the details and try again.' }
  finally { busy.value = false }
}
async function promote(row: typeof rows.value[number]) {
  if (!window.confirm('Give ' + row.name + ' permission to edit the whole tree?')) return
  try {
    if (!props.demo) await http.put('/viewers/' + row.id + '/role', { email: row.email, role: 'Editor' })
    row.role = 'Editor'
  } catch { message.value = 'Could not change this role.' }
}
async function reset(row: typeof rows.value[number]) {
  if (!window.confirm('Clear the password and sign out ' + row.email + '?')) return
  if (props.demo) { row.needs_setup = true; message.value = 'Preview only. No email sent.'; return }
  try { await http.post('/users/' + row.id + '/reset'); row.needs_setup = true; message.value = 'Reset email sent.' }
  catch { message.value = 'Could not send the reset email.' }
}
</script>
<template>
  <section class="accounts">
    <header><h1>{{ title }}</h1><button v-if="admin && !profile" class="pill accent" @click="emit('hq')">Gene HQ</button><button class="pill" @click="emit('close')">{{ admin && !demo ? 'Back' : 'Back to tree' }}</button></header>
    <template v-if="demo">
      <p>Preview only · No real accounts or emails</p>
      <button class="pill" @click="admin = !admin">Preview {{ admin ? 'Owner' : 'Admin' }}</button>
      <button class="pill" @click="emit('start')">Try Start Family Tree</button>
    </template>
    <div class="columns">
      <section v-if="admin && !profile"><h2>Stats</h2>
        <table><tbody><tr v-for="(value, key) in stats" :key="key"><th>{{ key }}</th><td>{{ value }}</td></tr></tbody></table>
      </section>
      <section>
        <h2 v-if="!profile">Users</h2>
        <form @submit.prevent="submit">
          <label v-if="admin || profile">Name<input v-model.trim="name" required maxlength="120" /></label>
          <label>Email<input v-model.trim="email" type="email" required /></label>
          <template v-if="profile">
            <label>New password (optional, 8+ characters)<input v-model="password" type="password" minlength="8" maxlength="72" autocomplete="new-password" /></label>
            <label>Confirm password<input v-model="confirm" type="password" autocomplete="new-password" /></label>
          </template>
          <label v-else>Role<select v-model="role"><option v-for="r in roles" :key="r">{{ r }}</option></select></label>
          <button class="pill accent" :disabled="busy">{{ profile ? 'Save' : admin ? 'Create user' : 'Invite' }}</button>
        </form>
        <p v-if="message" role="status">{{ message }}</p>
        <div v-if="!profile" class="scroll"><table>
          <thead><tr><th>Account</th><th>Role</th><th>Password</th></tr></thead>
          <tbody><tr v-for="row in rows" :key="row.id">
            <td>{{ row.name }}<small>{{ row.email }}</small></td><td>{{ row.role }}<button v-if="!admin && row.role === 'Contributor'" class="pill" @click="promote(row)">Make Editor</button><small v-if="row.owner && admin">{{ row.owner }}</small></td>
            <td><small v-if="row.needs_setup">Setup needed</small><button v-if="row.id !== account.id" class="pill" @click="reset(row)">Reset</button></td>
          </tr></tbody>
        </table></div>
      </section>
    </div>
  </section>
</template>
<style scoped>
.accounts { flex:1; overflow:auto; padding:clamp(16px,4vw,48px); }
header, form { display:flex; gap:12px; align-items:center; flex-wrap:wrap; justify-content:space-between; }
.columns { display:flex; flex-wrap:wrap; gap:20px; margin-top:24px; align-items:flex-start; }
.columns section { background:white; padding:20px; border-radius:16px; flex:1 1 520px; min-width:0; }
.columns section:has(h2:first-child + table) { flex:1 1 220px; }
h2 { font-size:21px; margin-bottom:14px; }
form { align-items:end; justify-content:flex-start; }
label { flex:1 1 140px; min-width:0; font-size:14px; }
input,select { display:block; width:100%; font-size:16px; border:1px solid #ccc; padding:8px; border-radius:8px; }
table { width:100%; border-collapse:collapse; font-size:14px; }
.scroll { overflow:auto; margin-top:18px; }
th,td { text-align:left; padding:10px 6px; border-bottom:1px solid #eee; }
small { display:block; color:#555; }
p { margin:12px 0; }
.pill { white-space:nowrap; margin-right:6px; }
</style>
