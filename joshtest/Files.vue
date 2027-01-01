<script setup lang="ts">
import DateField from './DateField.vue'
import { parseDate } from './dateInput'
import { computed, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import { ACCEPT, asPhoto, contentUrl, deleteFile, failure, isImage, listFiles, noteOn, size, updateFile, uploadFile, type FileItem } from './files'
import { storage } from './mode'
import { noteFiles } from './added'
import { hideNote, showNote } from './hover'

const props = defineProps<{ personId: string, canEdit: boolean, editing?: boolean, photoId?: string, storyPhotos?: string[],
  /** Timeline events a file can go with, and which one each file goes with now. */
  moments?: [key: string, label: string][], links?: Record<string, string> }>()
const emit = defineEmits<{ photo: [id: string], link: [id: string, moment: string], removed: [id: string] }>()

const items = ref<FileItem[]>([])
const loading = ref(true)
const problem = ref('')
const layout = ref<'grid' | 'list'>(localStorage.getItem(storage + ':files-view') === 'list' ? 'list' : 'grid')
const sort = ref<'new' | 'name' | 'date'>('new')
const view = computed(() => props.editing ? layout.value : 'grid')
watch(layout, v => { try { localStorage.setItem(storage + ':files-view', v) } catch { /* fine */ } })

async function load() {
  const id = props.personId
  try {
    const list = await listFiles(id)
    if (id === props.personId) items.value = list
  } catch { if (id === props.personId) problem.value = 'Couldn’t load attachments.' } finally { if (id === props.personId) loading.value = false }
}
onMounted(load)

const sorted = computed(() => {
  const list = [...items.value]
  if (sort.value === 'name') list.sort((a, b) => a.filename.localeCompare(b.filename, undefined, { numeric: true }))
  else if (sort.value === 'date') list.sort((a, b) => (a.date ?? '9999').localeCompare(b.date ?? '9999'))
  else list.reverse()
  return list
})
// A big picture used as the profile photo gets a small copy, "name (profile).jpg". While the picture it came from is
// still here, that copy is not a second attachment: it is left out, and the original stands for the profile photo.
const original = computed(() => {
  const copy = items.value.find(f => f.id === props.photoId)
  const from = copy?.filename.replace(/ \(profile\)(?=\.[^.]*$)/, '')
  return copy && from !== copy.filename ? items.value.find(f => f.id !== copy.id && isImage(f) && f.filename.replace(/\.[^.]*$/, '') === from!.replace(/\.[^.]*$/, '')) : undefined
})
const isProfile = (f: FileItem) => f.id === props.photoId || f.id === original.value?.id
const shown = computed(() => sorted.value.filter(f => !(original.value && f.id === props.photoId)))
// The API has no folders, so files are shelved by kind.
const shelves = computed(() => [
  { key: 'photos', title: 'Photos', icon: 'mdi-image-multiple-outline', files: shown.value.filter(isImage) },
  { key: 'documents', title: 'Documents', icon: 'mdi-file-document-multiple-outline', files: shown.value.filter(f => !isImage(f)) },
].filter(s => s.files.length))
const shut = reactive<Record<string, boolean>>({})

// Thumbnails load as they scroll into view.
const thumbs = reactive<Record<string, string>>({})
const seen = new IntersectionObserver(entries => {
  for (const entry of entries) {
    if (!entry.isIntersecting) continue
    const id = (entry.target as HTMLElement).dataset.id!
    seen.unobserve(entry.target)
    contentUrl(props.personId, id).then(url => { thumbs[id] = url }).catch(() => {})
  }
}, { rootMargin: '200px' })
const watchThumb = (el: unknown) => { if (el instanceof HTMLElement && !thumbs[el.dataset.id!]) seen.observe(el) }
onBeforeUnmount(() => seen.disconnect())

// Adding: the button, or files dropped anywhere on the section.
const picker = ref<HTMLInputElement>()
const queue = ref<{ name: string, state: 'waiting' | 'sending' | 'failed', why?: string }[]>([])
const over = ref(false)
async function add(files: FileList | File[] | null | undefined) {
  if (!files?.length || !props.canEdit) return
  const batch = [...files].map(file => ({ file, row: reactive({ name: file.name, state: 'waiting' as 'waiting' | 'sending' | 'failed', why: '' }) }))
  queue.value = [...queue.value.filter(r => r.state !== 'failed'), ...batch.map(b => b.row)]
  const sent: string[] = [], to = props.personId
  for (const { file, row } of batch) {
    row.state = 'sending'
    try {
      const item = await uploadFile(to, file)
      items.value = [...items.value, item]
      sent.push(item.id)
      queue.value = queue.value.filter(r => r !== row)
    } catch (err) {
      row.state = 'failed'
      row.why = failure(err, 'Couldn’t upload.')
    }
  }
  if (picker.value) picker.value.value = ''
  await noteFiles(to, sent)
}
function drop(event: DragEvent) { over.value = false; if (props.editing) add(event.dataTransfer?.files) }

// Looking at one file.
const openId = ref('')
const current = computed(() => sorted.value.find(f => f.id === openId.value))
const big = ref('')
const meta = reactive({ date: '', comment: '' })
const busy = ref(false)
let dropping = false
const note = ref('')
watch(current, async (item, before) => {
  // Moving on or closing keeps what was typed about the last file.
  if (before && before.id !== item?.id && props.canEdit && !dropping && items.value.some(f => f.id === before.id) && (meta.date !== (before.date ?? '') || meta.comment !== before.comment)) {
    const date = parseDate(meta.date), comment = meta.comment
    if (date === null || (date && date.length !== 10)) return
    updateFile(props.personId, before.id, date, comment)
      .then(next => { items.value = items.value.map(f => f.id === before.id ? next : f) })
      .catch(err => { problem.value = `Couldn’t save the note on ${before.filename}. ` + failure(err, '') })
  }
  big.value = note.value = ''
  if (!item) return
  meta.date = item.date ?? ''
  meta.comment = item.comment
  try { const url = await contentUrl(props.personId, item.id); if (openId.value === item.id) big.value = url } catch { note.value = 'Couldn’t open this file.' }
})
const changed = computed(() => !!current.value && (meta.date !== (current.value.date ?? '') || meta.comment !== current.value.comment))
function canLeave() {
  const date = parseDate(meta.date)
  if (date !== null && (!date || date.length === 10)) return true
  note.value = 'Choose a full date or clear the date before closing.'
  return false
}
function closeFile() { if (canLeave()) openId.value = '' }
function step(by: number) {
  if (!canLeave()) return
  const list = shown.value, i = list.findIndex(f => f.id === openId.value)
  if (i >= 0 && list.length > 1) openId.value = list[(i + by + list.length) % list.length].id
}
function keys(event: KeyboardEvent) {
  if (confirmDialog.value?.open) {
    if (event.key === 'Escape') { event.stopPropagation(); confirmDialog.value.close() }
    return
  }
  if (!openId.value) return
  const typing = ['INPUT', 'TEXTAREA'].includes((event.target as HTMLElement).tagName)
  if (event.key === 'Escape') { event.stopPropagation(); closeFile() }
  else if (!typing && event.key === 'ArrowRight') step(1)
  else if (!typing && event.key === 'ArrowLeft') step(-1)
}
onMounted(() => window.addEventListener('keydown', keys, true))
onBeforeUnmount(() => window.removeEventListener('keydown', keys, true))
async function saveMeta() {
  const item = current.value
  if (!item) return
  busy.value = true
  try {
    const date = parseDate(meta.date)
    if (date === null || (date && date.length !== 10)) return void (note.value = 'Choose a full date before saving.')
    const next = await updateFile(props.personId, item.id, date, meta.comment)
    items.value = items.value.map(f => f.id === item.id ? next : f)
  } catch (err) { note.value = failure(err, 'Couldn’t save.') } finally { busy.value = false }
}
const pending = ref<FileItem>()
const confirmDialog = ref<HTMLDialogElement>()
function remove(item: FileItem) {
  if (!props.canEdit || busy.value) return
  pending.value = item
  confirmDialog.value?.showModal()
}
async function confirmRemoval() {
  const item = pending.value
  if (!item || busy.value || !confirmDialog.value?.open) return
  confirmDialog.value.close()
  problem.value = note.value = ''
  busy.value = dropping = true
  try {
    await deleteFile(props.personId, item.id)
    if (openId.value === item.id) openId.value = ''
    delete thumbs[item.id]
    items.value = items.value.filter(f => f.id !== item.id)
    emit('removed', item.id)
  } catch (err) { problem.value = note.value = failure(err, 'Couldn’t delete the attachment.') } finally { busy.value = false; setTimeout(() => { dropping = false }) }
}
// A big picture is copied down to a small one first, so cards across the tree stay quick.
async function useAsPhoto() {
  const item = current.value
  if (!item || !big.value) return
  busy.value = true
  try {
    const { id, copy } = await asPhoto(props.personId, item)
    if (copy) items.value = [...items.value, copy]
    emit('photo', id)
  } catch (err) { note.value = failure(err, 'Couldn’t set the profile photo.') } finally { busy.value = false }
}
defineExpose({ items, pick: () => picker.value?.click(), open: (id: string) => { if (items.value.some(f => f.id === id)) openId.value = original.value && id === props.photoId ? original.value.id : id }, added: (item: FileItem) => { items.value = [...items.value, item] } })
</script>

<template>
  <section class="files" :class="{ over, gallery: !editing }" @dragover.prevent="over = canEdit && !!editing" @dragleave="over = false" @drop.prevent="drop">
    <header class="files-bar">
      <h3>Attachments <span v-if="shown.length">{{ shown.length }}</span></h3>
      <template v-if="shown.length && editing">
        <select v-if="shown.length > 1" v-model="sort" aria-label="Sort attachments"><option value="new">Newest</option><option value="name">Name</option><option value="date">Date</option></select>
        <div class="files-view" role="group" aria-label="Attachment layout">
          <button type="button" :aria-pressed="view === 'grid'" aria-label="Grid" title="Grid" @click="layout = 'grid'"><i class="mdi mdi-view-grid-outline" /></button>
          <button type="button" :aria-pressed="view === 'list'" aria-label="List" title="List" @click="layout = 'list'"><i class="mdi mdi-format-list-bulleted" /></button>
        </div>
      </template>
      <button v-if="canEdit && editing" type="button" class="pill files-add" aria-label="Add attachments" title="Add attachments" @click="picker?.click()"><i class="mdi mdi-plus" /></button>
      <input ref="picker" class="files-input" type="file" multiple :accept="ACCEPT" @change="add(picker?.files)" />
    </header>
    <p v-if="problem" role="alert">{{ problem }}</p>

    <ul v-if="queue.length" class="files-queue">
      <li v-for="row in queue" :key="row.name" :class="row.state">
        <i class="mdi" :class="row.state === 'failed' ? 'mdi-alert-circle-outline' : 'mdi-loading mdi-spin'" />
        <span>{{ row.name }}</span><small>{{ row.state === 'failed' ? row.why : row.state === 'sending' ? 'Uploading…' : 'Waiting' }}</small>
      </li>
    </ul>

    <p v-if="loading" class="files-empty">Loading…</p>
    <button v-else-if="!shown.length && canEdit && editing" type="button" class="files-drop" @click="picker?.click()">
      <i class="mdi mdi-tray-arrow-up" /><span>Drop photos or PDFs here, or click to choose</span>
    </button>
    <p v-else-if="!shown.length" class="files-empty">No attachments yet.</p>

    <div v-for="shelf in shelves" :key="shelf.key" class="shelf">
      <button type="button" class="shelf-head" :aria-expanded="!shut[shelf.key]" @click="shut[shelf.key] = !shut[shelf.key]">
        <i class="mdi" :class="shut[shelf.key] ? 'mdi-chevron-right' : 'mdi-chevron-down'" /><i class="mdi" :class="shut[shelf.key] ? 'mdi-folder-outline' : 'mdi-folder-open-outline'" />
        {{ shelf.title }} <small>{{ shelf.files.length }}</small>
      </button>
      <ul v-if="!shut[shelf.key] || (!editing && shelves.length === 1)" class="file-list" :class="view">
        <li v-for="item in shelf.files" :key="item.id" :class="{ 'can-remove': editing && canEdit }">
          <button v-if="editing && canEdit" type="button" class="circle attachment-delete" :disabled="busy"
            :aria-label="'Delete attachment ' + item.filename" title="Delete attachment" @click="remove(item)"><i class="mdi mdi-trash-can-outline" /></button>
          <button type="button" class="file" :title="noteOn(item) ? undefined : item.filename" @click="openId = item.id"
            @pointerenter="showNote($event, () => noteOn(item))" @pointerleave="hideNote" @pointerdown="hideNote">
            <span class="thumb" :ref="isImage(item) ? watchThumb : undefined" :data-id="item.id">
              <img v-if="thumbs[item.id]" :src="thumbs[item.id]" alt="" />
              <i v-else class="mdi" :class="isImage(item) ? 'mdi-image-outline' : 'mdi-file-pdf-box'" />
              <b v-if="isProfile(item)" class="badge">Profile</b>
            </span>
            <span class="file-name">{{ item.filename }}</span>
            <small>{{ [item.date, size(item.size)].filter(Boolean).join(' · ') }}</small>
          </button>
        </li>
      </ul>
    </div>
    <div v-if="over" class="files-over"><i class="mdi mdi-tray-arrow-up" /> Drop to add</div>

    <Teleport to="body">
      <div v-if="current" class="viewer" role="dialog" aria-modal="true" :aria-label="current.filename" @pointerdown.self="closeFile">
        <div class="viewer-stage" @pointerdown.self="closeFile">
          <button v-if="sorted.length > 1" type="button" class="circle nav prev" aria-label="Previous file" @click="step(-1)"><i class="mdi mdi-chevron-left" /></button>
          <img v-if="big && isImage(current)" :src="big" :alt="current.filename" />
          <iframe v-else-if="big" :src="big" :title="current.filename" />
          <p v-else class="viewer-wait">{{ note || 'Opening…' }}</p>
          <button v-if="sorted.length > 1" type="button" class="circle nav next" aria-label="Next file" @click="step(1)"><i class="mdi mdi-chevron-right" /></button>
        </div>
        <aside class="viewer-side">
          <button type="button" class="circle close" aria-label="Close" @click="closeFile"><i class="mdi mdi-close" /></button>
          <h2>{{ current.filename }}</h2>
          <p class="viewer-facts">{{ isImage(current) ? 'Photo' : 'PDF' }} · {{ size(current.size) }}</p>
          <template v-if="canEdit">
            <label>Date<DateField v-model="meta.date" name="file-date" full /></label>
            <label>Note<textarea v-model="meta.comment" name="file-note" rows="4" maxlength="4000" /></label>
            <label v-if="moments?.length">On the timeline<select name="file-event" :value="links?.[current.id] ?? ''" @change="emit('link', current.id, ($event.target as HTMLSelectElement).value)"><option value="">Not on the timeline</option><option v-for="[key, label] in moments" :key="key" :value="key">{{ label }}</option></select></label>
            <button v-if="changed" type="button" class="pill accent" :disabled="busy" @click="saveMeta">Save</button>
          </template>
          <template v-else>
            <p v-if="current.date">{{ current.date }}</p>
            <p v-if="current.comment" class="viewer-note">{{ current.comment }}</p>
          </template>
          <p v-if="note && big" role="alert">{{ note }}</p>
          <div class="viewer-actions">
            <a v-if="big" class="pill" :href="big" :download="current.filename"><i class="mdi mdi-download" /> Download</a>
            <template v-if="canEdit">
              <button v-if="isImage(current) && !isProfile(current)" type="button" class="pill" :disabled="busy || !big" @click="useAsPhoto"><i class="mdi mdi-account-circle-outline" /> Use as profile photo</button>
              <span v-else-if="isProfile(current)" class="viewer-is"><i class="mdi mdi-check" /> Profile photo</span>
              <button type="button" class="pill danger" :disabled="busy" @click="remove(current)"><i class="mdi mdi-delete-outline" /> Delete attachment</button>
            </template>
          </div>
        </aside>
      </div>
      <dialog ref="confirmDialog" class="person-delete-dialog" aria-labelledby="attachment-delete-heading" @keydown.esc.stop>
        <h2 id="attachment-delete-heading">Delete attachment?</h2>
        <p>“{{ pending?.filename }}” will be permanently deleted from the server. This cannot be undone.</p>
        <p v-if="pending && storyPhotos?.includes(pending.id)">This photo will also disappear from stories that use it.</p>
        <div>
          <button type="button" class="pill dark" autofocus @click="confirmDialog?.close()">Cancel</button>
          <button type="button" class="pill danger sure" @click="confirmRemoval">Delete permanently</button>
        </div>
      </dialog>
    </Teleport>
  </section>
</template>
