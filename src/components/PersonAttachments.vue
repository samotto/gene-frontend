<template>
  <section class="attachments">
    <div class="d-flex align-center justify-space-between">
      <strong>Attachments</strong>
      <v-btn v-if="canEdit" icon="mdi-paperclip-plus" size="small" variant="text" title="Add attachment" aria-label="Add attachment" @click="startEdit()" />
    </div>
    <v-alert v-if="error" type="error" density="compact" class="my-2">{{ error }}</v-alert>
    <div v-if="loading" class="text-caption">Loading…</div>
    <div v-else-if="!items.length" class="text-caption">No attachments</div>
    <div v-for="item in items" :key="item.id" class="attachment-row">
      <v-btn size="small" variant="text" :prepend-icon="item.content_type === 'application/pdf' ? 'mdi-file-pdf-box' : 'mdi-image'" class="attachment-name" @click="open(item)">
        {{ item.filename }}
      </v-btn>
      <div v-if="item.date" class="text-caption">{{ item.date }}</div>
      <div v-if="item.comment" class="text-caption attachment-comment">{{ item.comment }}</div>
      <div v-if="canEdit">
        <v-btn icon="mdi-pencil" size="x-small" variant="text" title="Edit attachment" @click="startEdit(item)" />
        <v-btn icon="mdi-delete" size="x-small" variant="text" title="Delete attachment" @click="remove(item)" />
      </div>
    </div>
    <v-dialog v-model="dialog" max-width="460" persistent>
      <v-card>
        <v-card-title>{{ editing ? 'Edit attachment' : 'Add attachment' }}</v-card-title>
        <v-card-text>
          <v-alert v-if="dialogError" type="error" density="compact" class="mb-3">{{ dialogError }}</v-alert>
          <v-file-input v-if="!editing" v-model="file" label="Image or PDF (20 MB max)" accept="image/jpeg,image/png,image/gif,image/webp,application/pdf" />
          <div v-else class="mb-3">{{ editing.filename }}</div>
          <v-text-field v-model="date" type="date" label="Date (optional)" />
          <v-textarea v-model="comment" label="Comment (optional)" rows="3" maxlength="4000" />
        </v-card-text>
        <v-card-actions>
          <v-spacer />
          <v-btn :disabled="saving" @click="dialog = false">Cancel</v-btn>
          <v-btn color="primary" :loading="saving" :disabled="!editing && !selectedFile" @click="save">Save</v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>
    <v-dialog v-model="preview" max-width="900">
      <v-card v-if="previewItem">
        <v-card-title>{{ previewItem.filename }}</v-card-title>
        <v-card-text>
          <div v-if="previewItem.date">{{ previewItem.date }}</div>
          <div v-if="previewItem.comment" class="mb-3 attachment-comment">{{ previewItem.comment }}</div>
          <img v-if="previewItem.content_type.startsWith('image/')" :src="previewUrl" class="preview-image" :alt="previewItem.filename" />
          <iframe v-else :src="previewUrl" title="PDF preview" class="pdf-preview" />
        </v-card-text>
        <v-card-actions>
          <v-btn :href="previewUrl" :download="previewItem.filename">Download</v-btn>
          <v-spacer /><v-btn @click="preview = false">Close</v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>
  </section>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import http from '../api/http'

interface Attachment {
  id: string
  filename: string
  content_type: string
  size: number
  date: string | null
  comment: string
}

const props = defineProps<{ personId: string }>()
const items = ref<Attachment[]>([])
const canEdit = ref(false)
const loading = ref(false)
const error = ref('')
const dialogError = ref('')
const dialog = ref(false)
const saving = ref(false)
const editing = ref<Attachment | null>(null)
const file = ref<File | File[] | null>(null)
const date = ref('')
const comment = ref('')
const preview = ref(false)
const previewItem = ref<Attachment | null>(null)
const previewUrl = ref('')
const base = computed(() => `/family/person/${props.personId}/attachments`)
const selectedFile = computed(() => Array.isArray(file.value) ? file.value[0] : file.value)

async function load() {
  const path = base.value
  loading.value = true
  error.value = ''
  try {
    const [list, profile] = await Promise.all([http.get<Attachment[]>(path), http.get('/users/me')])
    if (path !== base.value) return
    items.value = list.data
    canEdit.value = ['Owner', 'Admin'].includes(profile.data.role)
  } catch {
    if (path === base.value) error.value = 'Unable to load attachments.'
  } finally {
    if (path === base.value) loading.value = false
  }
}

function startEdit(item: Attachment | null = null) {
  editing.value = item
  file.value = null
  date.value = item?.date ?? ''
  comment.value = item?.comment ?? ''
  dialogError.value = ''
  dialog.value = true
}

async function save() {
  const path = base.value
  saving.value = true
  dialogError.value = ''
  try {
    if (editing.value) {
      await http.put(`${path}/${editing.value.id}`, { date: date.value || null, comment: comment.value })
    } else if (selectedFile.value) {
      const data = new FormData()
      data.append('file', selectedFile.value)
      if (date.value) data.append('attachment_date', date.value)
      data.append('comment', comment.value)
      await http.post(path, data, { timeout: 120000 })
    }
    dialog.value = false
    if (path === base.value) await load()
  } catch (err: any) {
    dialogError.value = typeof err.response?.data?.detail === 'string' ? err.response.data.detail : 'Unable to save attachment.'
  } finally {
    saving.value = false
  }
}

async function remove(item: Attachment) {
  if (!window.confirm(`Delete ${item.filename}?`)) return
  try {
    await http.delete(`${base.value}/${item.id}`)
    await load()
  } catch {
    error.value = 'Unable to delete attachment.'
  }
}

function clearPreview() {
  if (previewUrl.value) URL.revokeObjectURL(previewUrl.value)
  previewUrl.value = ''
  previewItem.value = null
}

async function open(item: Attachment) {
  const path = base.value
  try {
    const { data } = await http.get(`${path}/${item.id}/content`, { responseType: 'blob', timeout: 120000 })
    if (path !== base.value) return
    clearPreview()
    previewUrl.value = URL.createObjectURL(data)
    previewItem.value = item
    preview.value = true
  } catch {
    error.value = 'Unable to open attachment.'
  }
}

watch(() => props.personId, () => {
  items.value = []
  canEdit.value = false
  dialog.value = false
  preview.value = false
  clearPreview()
  void load()
}, { immediate: true })
watch(preview, value => { if (!value) clearPreview() })
onBeforeUnmount(clearPreview)
</script>

<style scoped>
.attachments { padding: 8px; border: 1px solid #c5c5d5; border-radius: 4px; }
.attachment-row { padding: 8px 0; border-bottom: 1px solid #ddd; }
.attachment-name { max-width: 100%; padding-inline: 0; text-transform: none; }
.attachment-name :deep(.v-btn__content) { overflow: hidden; text-overflow: ellipsis; display: block; }
.attachment-comment { white-space: pre-wrap; overflow-wrap: anywhere; }
.preview-image { display: block; max-width: 100%; max-height: 65vh; margin: auto; }
.pdf-preview { width: 100%; height: 65vh; border: 0; }
</style>
