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
const profileName = ref(props.account.name)
const profileEmail = ref(props.account.email)
const email = ref('')
const name = ref('')
const password = ref('')
const confirm = ref('')
const message = ref('')
const busy = ref(false)
const rows = ref<(AuthUser & { needs_setup?: boolean })[]>([])
const stats = ref<Record<string, number>>({})
const title = computed(() => props.profile ? 'Profile and password' : admin.value ? 'Administration' : 'Family users')
const path = computed(() => admin.value ? '/users' : '/viewers')
// The numbers shown as tiles, in the words the rest of Gene uses.
const TILES = [['Trees', 'family trees'], ['People', 'people'], ['Events', 'events'], ['Locations', 'places'], ['Attachments', 'files'], ['Users', 'accounts']] as const
const ROLES = ['Admin', 'Owner', 'Editor', 'Viewer', 'Contributor'] as const
const initials = (text: string) => text.split(/[\s·@.]+/).filter(Boolean).slice(0, 2).map(w => w[0].toUpperCase()).join('')
const adding = ref(false)
// A family member's row names whose family it is, by name when that owner is on the list.
const family = (owner: string) => rows.value.find(r => r.email === owner)?.name || owner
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
async function submit(self = false) {
  if (self && password.value !== confirm.value) return void (message.value = 'Passwords do not match.')
  if (props.demo && self) return void (message.value = 'Preview only. No changes saved.')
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
    if (self) {
      await http.put('/users/me', { email: profileEmail.value, name: profileName.value })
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
    <div class="ac-wrap">
      <header>
        <h1>{{ profile ? 'Account' : title }}</h1>
        <button class="pill" @click="emit('close')">{{ admin && !demo ? 'Back' : 'Back to tree' }}</button>
      </header>
      <section class="ac-card">
        <div class="ac-head"><div><h2>{{ account.name }}</h2><p>{{ account.email }} · {{ account.role }}</p></div></div>
        <div class="ac-demo"><slot /></div>
        <details v-if="!demo">
          <summary>Profile and password</summary>
          <form @submit.prevent="submit(true)">
            <label>Name<input v-model.trim="profileName" required maxlength="120" /></label>
            <label>Email<input v-model.trim="profileEmail" type="email" required /></label>
            <label>New password (optional, 8+ characters)<input v-model="password" type="password" minlength="8" maxlength="72" autocomplete="new-password" /></label>
            <label>Confirm password<input v-model="confirm" type="password" autocomplete="new-password" /></label>
            <button class="pill accent" :disabled="busy">Save</button>
          </form>
        </details>
        <p v-if="message" class="ac-msg" role="status">{{ message }}</p>
      </section>
      <div v-if="demo" class="ac-demo">
        <span>Preview only · No real accounts or emails</span>
        <button class="pill" @click="admin = !admin">Preview {{ admin ? 'Owner' : 'Admin' }}</button>
        <button class="pill" @click="emit('start')">Try Start Family Tree</button>
      </div>

      <template v-if="admin && !profile">
        <button class="ac-hq" aria-label="Gene HQ" @click="emit('hq')">
          <i class="mdi mdi-clipboard-check-outline" aria-hidden="true" />
          <span><b>Gene HQ</b><small>Tasks, features and questions for building Gene</small></span>
          <i class="mdi mdi-chevron-right" aria-hidden="true" />
        </button>
        <div class="ac-tiles" aria-label="Stats">
          <div v-for="[key, label] in TILES" :key="key"><b>{{ stats[key] ?? '–' }}</b><span>{{ label }}</span></div>
        </div>
      </template>

      <section v-if="!profile" class="ac-card">
        <div v-if="!profile" class="ac-head">
          <div>
            <h2>{{ admin ? 'Accounts' : 'Family users' }}</h2>
            <p v-if="admin" class="ac-roles"><template v-for="r in ROLES" :key="r"><span v-if="stats[r]">{{ stats[r] }} {{ r }}</span></template></p>
          </div>
          <button class="pill" :class="{ accent: !adding }" @click="adding = !adding">{{ adding ? 'Close' : admin ? 'New account' : 'Invite someone' }}</button>
        </div>
        <form v-if="adding" :class="{ 'ac-new': !profile }" @submit.prevent="submit()">
          <label v-if="admin || profile">Name<input v-model.trim="name" required maxlength="120" /></label>
          <label>Email<input v-model.trim="email" type="email" required /></label>
          <label>Role<select v-model="role"><option v-for="r in roles" :key="r">{{ r }}</option></select></label>
          <button class="pill accent" :disabled="busy">{{ profile ? 'Save' : admin ? 'Create user' : 'Invite' }}</button>
        </form>
        <ul v-if="!profile" class="ac-list">
          <li v-for="row in rows" :key="row.id">
            <span class="ac-av" :class="row.role" aria-hidden="true">{{ initials(row.name || row.email) }}</span>
            <span class="ac-who"><b>{{ row.name }}<em v-if="row.id === account.id">You</em></b><small>{{ row.email }}</small></span>
            <span class="ac-role">
              <span class="ac-pill" :class="row.role">{{ row.role }}</span>
              <small v-if="row.owner && admin">{{ family(row.owner) }}’s family</small>
            </span>
            <span class="ac-do">
              <small v-if="row.needs_setup" class="ac-wait">Setup needed</small>
              <button v-if="!admin && row.role === 'Contributor'" class="pill" @click="promote(row)">Make Editor</button>
              <button v-if="row.id !== account.id" class="pill" :aria-label="'Reset the password for ' + row.name" title="Clear the password and email a new setup link" @click="reset(row)">Reset</button>
            </span>
          </li>
          <li v-if="!rows.length" class="ac-none">Nobody here yet.</li>
        </ul>
      </section>
    </div>
  </section>
</template>
<style scoped>
.accounts { flex:1; overflow:auto; padding:clamp(12px,4vw,44px); }
.ac-wrap { max-width:980px; margin-inline:auto; display:flex; flex-direction:column; gap:14px; }
header { display:flex; gap:12px; align-items:center; justify-content:space-between; }
h1 { font-size:clamp(28px,6vw,38px); font-weight:620; letter-spacing:-.045em; line-height:1.06; }
h2 { font-size:22px; font-weight:620; letter-spacing:-.02em; }
.ac-demo { display:flex; flex-wrap:wrap; gap:8px; align-items:center; color:var(--muted); font-size:14px; }
.ac-demo span { margin-right:auto; }
.pill { white-space:nowrap; }

.ac-hq { display:flex; align-items:center; gap:14px; width:100%; padding:16px 18px; border-radius:6px 22px 22px 22px; background:var(--blue); color:white; text-align:left; transition:background .2s; }
.ac-hq:hover { background:#104bcf; }
.ac-hq > i:first-child { font-size:28px; }
.ac-hq > i:last-child { font-size:24px; opacity:.8; }
.ac-hq span { flex:1; min-width:0; display:flex; flex-direction:column; }
.ac-hq b { font-size:20px; font-weight:620; letter-spacing:-.02em; }
.ac-hq small { font-size:14px; color:white; opacity:.85; }

.ac-tiles { display:grid; grid-template-columns:repeat(auto-fit,minmax(104px,1fr)); gap:8px; }
.ac-tiles div { background:var(--white); border-radius:16px; padding:12px 14px; display:flex; flex-direction:column; gap:2px; }
.ac-tiles b { font:500 26px/1.1 'Red Hat Mono Variable', monospace; letter-spacing:-.04em; }
.ac-tiles span { font-size:13px; color:var(--muted); }

.ac-card { background:var(--white); border-radius:6px 22px 22px 22px; padding:clamp(14px,3vw,24px); display:flex; flex-direction:column; gap:14px; }
.ac-head { display:flex; gap:12px; align-items:center; justify-content:space-between; }
.ac-roles { display:flex; flex-wrap:wrap; gap:2px 12px; margin-top:2px; color:var(--muted); font-size:14px; }
form { display:flex; flex-wrap:wrap; gap:10px; align-items:end; }
form.ac-new { background:var(--paper); border-radius:16px; padding:14px; }
label { flex:1 1 170px; min-width:0; font-size:14px; font-weight:580; }
input, select { display:block; width:100%; height:46px; margin-top:4px; padding:0 12px; border:1.5px solid #8d908a; border-radius:12px; background:white; font-size:16px; font-weight:400; }
form .pill { height:46px; }
.ac-msg { border-left:3px solid var(--blue); padding:2px 0 2px 12px; color:var(--muted); font-size:15px; }

.ac-list { list-style:none; margin:0; padding:0; display:flex; flex-direction:column; gap:6px; }
.ac-list li { display:grid; grid-template-columns:44px minmax(0,1fr) 170px 200px; gap:4px 12px; align-items:center; background:#efefe9; border-radius:6px 16px 16px 16px; padding:10px 12px; }
.ac-av { width:44px; height:44px; border-radius:50%; background:#d5d6cf; display:grid; place-items:center; font-weight:620; font-size:15px; color:#4a4c48; }
.ac-av.Admin { background:var(--blue); color:white; }
.ac-av.Owner { background:var(--ink); color:white; }
.ac-who, .ac-role { min-width:0; display:flex; flex-direction:column; align-items:flex-start; gap:1px; }
.ac-who b { font-weight:600; font-size:16px; overflow-wrap:anywhere; }
.ac-who em { margin-left:8px; padding:1px 7px; border-radius:8px; background:var(--white); font-style:normal; font-size:12px; font-weight:600; color:var(--muted); }
small { font-size:13px; color:var(--muted); overflow-wrap:anywhere; }
.ac-pill { padding:2px 10px; border-radius:20px; background:var(--white); font-size:13px; font-weight:600; }
.ac-pill.Admin { background:var(--blue); color:white; }
.ac-pill.Owner { background:var(--ink); color:white; }
.ac-do { display:flex; flex-wrap:wrap; gap:6px; align-items:center; justify-content:flex-end; }
.ac-do .pill { height:38px; padding:0 16px; font-size:14px; }
.ac-wait { padding:2px 9px; border-radius:20px; background:#fbe9c6; color:#7a4300; font-weight:600; }
.ac-list li.ac-none { display:block; background:none; color:var(--muted); text-align:center; }
@media (max-width:640px) {
  .ac-list li { grid-template-columns:44px minmax(0,1fr) auto; }
  .ac-av { grid-row:1 / 3; align-self:start; }
  .ac-role { grid-column:2; flex-direction:row; flex-wrap:wrap; align-items:center; gap:4px 8px; }
  .ac-do { grid-column:3; grid-row:1 / 3; flex-direction:column; align-items:flex-end; justify-content:center; }
}
</style>
