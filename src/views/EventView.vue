<template>
  <v-dialog v-model="isOpen" max-width="900">
    <v-card>
      <v-card-title class="modal-title d-flex justify-space-between align-center">
        <span>{{ isCreateMode ? 'New Event' : 'Event Details' }}</span>
        <div class="d-flex align-center ga-2">
          <div class="event-title-id">{{ form.id }}</div>
          <v-btn icon="mdi-close" variant="text" @click="isOpen = false" />
        </div>
      </v-card-title>

      <v-card-text>
        <v-form @submit.prevent="handleSave">
          <v-row dense>
            <v-col cols="12" md="10">
              <v-row>
                <v-col cols="12" md="6">
                  <v-text-field density="compact" variant="outlined" v-model="form.date" label="Date" />
                </v-col>
                <v-col cols="12" md="6">
                  <v-select
                    density="compact"
                    variant="outlined"
                    v-model="form.type"
                    :items="eventTypeItems"
                    label="Type"
                    clearable
                  />
                </v-col>
                <v-col cols="12" md="6">
                  <PersonField v-model="form.pId" :persons="dataStore.persons" label="Primary Person" variant="outlined" />
                </v-col>
                <v-col cols="12" md="6">
                  <PersonField v-model="form.oId" :persons="dataStore.persons" label="Other Person" variant="outlined" />
                </v-col>
                <v-col cols="12" md="6">
                  <div class="location-field-row">
                    <v-select
                      density="compact"
                      variant="outlined"
                      v-model="form.locId"
                      :items="locationItems"
                      item-title="title"
                      item-value="value"
                      label="Location"
                      clearable
                    />
                    <v-btn
                      icon="mdi-plus-circle"
                      variant="text"
                      color="green"
                      size="small"
                      title="Create New Location"
                      @click="openNewLocation"
                    />
                  </div>
                </v-col>
                <v-col cols="12">
                  <v-textarea
                    density="compact"
                    variant="outlined"
                    v-model="form.note"
                    label="Note"
                    rows="2"
                    :auto-grow="false"
                  />
                </v-col>
              </v-row>
            </v-col>

            <v-col cols="12" md="2" class="attachments-col pe-0">
              <div class="attachments-panel">
                <div class="attachments-title">Attachments</div>
                <div class="attachments-list">
                  <v-btn
                    v-for="(attachment, index) in attachmentUrls"
                    :key="`${form.id}-attachment-${index}`"
                    icon="mdi-file-document-outline"
                    variant="text"
                    size="default"
                    class="attachment-btn"
                    :title="attachment"
                    @click="openAttachment(attachment)"
                  />
                  <div v-if="attachmentUrls.length === 0" class="attachments-empty">No attachments</div>
                </div>
              </div>
            </v-col>
          </v-row>
        </v-form>
      </v-card-text>

      <v-card-actions>
        <v-btn color="error" variant="text" :disabled="isCreateMode" @click="confirmDelete = true">
          Delete
        </v-btn>
        <v-spacer />
        <v-btn variant="text" @click="isOpen = false">Cancel</v-btn>
        <v-btn color="primary" @click="handleSave">Save</v-btn>
      </v-card-actions>
    </v-card>
  </v-dialog>

  <v-dialog v-model="confirmDelete" max-width="420">
    <v-card>
      <v-card-title class="modal-title">Delete event?</v-card-title>
      <v-card-text>This action cannot be undone.</v-card-text>
      <v-card-actions>
        <v-spacer />
        <v-btn variant="text" @click="confirmDelete = false">Cancel</v-btn>
        <v-btn color="error" @click="handleDelete">Delete</v-btn>
      </v-card-actions>
    </v-card>
  </v-dialog>

  <v-snackbar v-model="snackbar.show" :color="snackbar.color">{{ snackbar.message }}</v-snackbar>

  <LocationView
    v-if="showLocationView"
    v-model="showLocationView"
    :location-id="null"
    @saved="handleLocationCreated"
  />
</template>

<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import PersonField from '../components/PersonField.vue'
import { useDataStore } from '../stores/data'
import type { Event } from '../types/models'
import LocationView from './LocationView.vue'

const props = defineProps<{
  modelValue: boolean
  eventId?: string | null
  defaultPrimaryPersonId?: string | null
}>()

const emit = defineEmits<{
  'update:modelValue': [value: boolean]
}>()

const dataStore = useDataStore()
const confirmDelete = ref(false)
const snackbar = reactive({ show: false, message: '', color: 'success' })
const showLocationView = ref(false)

const isOpen = computed({
  get: () => props.modelValue,
  set: (value: boolean) => emit('update:modelValue', value),
})

const isCreateMode = computed(() => !props.eventId)

const form = reactive<Event>({
  id: '',
  type: '',
  date: '',
  attachments: [],
  pId: '',
  oId: '',
  locId: '',
  note: '',
})

const attachmentUrls = computed(() => normalizeAttachments(form.attachments))

function normalizeAttachments(value: unknown): string[] {
  if (!Array.isArray(value)) {
    return []
  }

  return value
    .map((item) => (typeof item === 'string' ? item.trim() : ''))
    .filter((item) => item.length > 0)
}

function openAttachment(url: string) {
  window.open(url, '_blank', 'noopener,noreferrer')
}

const eventTypeItems = [
  'Adopted By',
  'Baptism',
  'Birth',
  'Citizenship',
  'Confirmation',
  'Death',
  'Marriage',
  'Divorce',
  'Employment',
  'Enlist',
  'Funeral',
  'Graduation',
  'Move',
  'Retirement',
]

const locationItems = computed(() =>
  dataStore.locations.map((location) => ({
    title: location.name || location.id,
    value: location.id,
  })),
)

watch(
  () => [props.eventId, props.modelValue],
  () => {
    if (!props.modelValue) return

    const existing = props.eventId ? dataStore.events.find((event) => event.id === props.eventId) : undefined
    Object.assign(form, {
      id: existing?.id ?? crypto.randomUUID(),
      type: existing?.type ?? '',
      date: existing?.date ?? '',
      attachments: normalizeAttachments(existing?.attachments ?? existing?.Attachments),
      pId: (existing?.pId as string) ?? props.defaultPrimaryPersonId ?? '',
      oId: (existing?.oId as string) ?? '',
      locId: (existing?.locId as string) ?? '',
      note: (existing?.note as string) ?? '',
    })
  },
  { immediate: true },
)

async function handleSave() {
  await dataStore.saveEvent({ ...form })
  snackbar.message = 'Event saved'
  snackbar.color = 'success'
  snackbar.show = true
  isOpen.value = false
}

async function handleDelete() {
  if (isCreateMode.value) return
  await dataStore.deleteEvent(form.id)
  confirmDelete.value = false
  snackbar.message = 'Event deleted'
  snackbar.color = 'success'
  snackbar.show = true
  isOpen.value = false
}

function openNewLocation() {
  showLocationView.value = true
}

function handleLocationCreated(locationId: string) {
  form.locId = locationId
  showLocationView.value = false
}
</script>

<style scoped>
.location-field-row {
  display: flex;
  align-items: center;
  gap: 4px;
}

.location-field-row :deep(.v-input) {
  flex: 1 1 auto;
}

.attachments-panel {
  display: flex;
  flex-direction: column;
  border: 1px solid rgba(0, 0, 128, 0.3);
  border-radius: 4px;
  min-height: 220px;
  height: 100%;
  width: 100%;
  max-width: 120px;
  margin-left: auto;
}

.attachments-col {
  padding-right: 0;
}

.attachments-title {
  font-size: 0.72rem;
  font-weight: 600;
  padding: 4px 6px;
  border-bottom: 1px solid rgba(0, 0, 128, 0.2);
}

.attachments-list {
  flex: 1 1 auto;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding: 4px;
}

.attachment-btn {
  align-self: flex-start;
}

.attachments-empty {
  font-size: 0.74rem;
  opacity: 0.7;
  padding: 2px;
}

.modal-title {
  background-color: navy;
  color: #FFFFFF;
}

.event-title-id {
  font-size: 0.72rem;
  font-weight: 400;
  opacity: 0.8;
}

:deep(.modal-title .v-btn) {
  color: #FFFFFF;
}

:deep(.modal-title .v-icon) {
  color: #FFFFFF;
}
</style>
