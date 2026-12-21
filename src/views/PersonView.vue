<template>
  <v-dialog v-model="isOpen" width="calc(100vw - 32px)" max-width="1320">
    <v-card>
      <v-card-title class="modal-title d-flex justify-space-between align-center">
        <div class="person-title-name">{{ personTitle }}</div>
        <div class="d-flex align-center ga-2">
          <div class="person-title-id">{{ form.id }}</div>
          <v-btn icon="mdi-close" variant="text" @click="isOpen = false" />
        </div>
      </v-card-title>

      <v-card-text>
        <v-form class="compact-person-form" @submit.prevent="handleSave">
          <v-row dense>
            <v-col cols="12" md="10">
              <v-row dense class="compact-form-row">
                <v-col cols="12">
                  <div class="person-primary-grid">
                    <div
                      class="profile-preview primary-grid-pic"
                      :class="{ 'profile-preview-clickable': hasProfileLink }"
                      :title="profilePreviewTitle"
                      @click="handleProfilePreviewClick"
                    >
                      <img
                        v-if="showProfileImage"
                        :src="embeddableProfileImageUrl"
                        alt="Profile"
                        class="profile-image"
                        @error="profileImageFailed = true"
                      />
                      <v-icon v-else icon="mdi-account" size="42" />
                  </div>
                    <div class="primary-grid-first">
                      <v-text-field density="compact" variant="outlined" v-model="form.first_name" label="First Name" />
                    </div>
                    <div class="primary-grid-middle">
                      <v-text-field density="compact" variant="outlined" v-model="form.middle_name" label="Middle Name" />
                    </div>
                    <div class="primary-grid-last">
                      <v-text-field density="compact" variant="outlined" v-model="form.last_name" label="Last Name" />
                    </div>
                    <div class="primary-grid-nickname">
                      <v-text-field density="compact" variant="outlined" v-model="form.nickname" label="Nickname" />
                    </div>
                    <div class="primary-grid-birth">
                      <v-text-field
                        density="compact"
                        variant="outlined"
                        v-model="form.dob"
                        label="Birth"
                        placeholder="YYYY-MM-DD"
                        :rules="[validateIsoDateRule]"
                      />
                    </div>
                    <div class="primary-grid-death">
                      <v-text-field
                        density="compact"
                        variant="outlined"
                        v-model="form.dod"
                        label="Death"
                        placeholder="YYYY-MM-DD"
                        :rules="[validateIsoDateRule]"
                      />
                    </div>
                    <div class="primary-grid-dad">
                      <div class="parent-field-row">
                        <PersonField v-model="form.dadId" :persons="otherPersons" label="Dad" variant="outlined" />
                        <v-btn
                          v-if="!isCreateMode"
                          class="parent-go-btn"
                          icon="mdi-arrow-right-circle"
                          variant="text"
                          color="primary"
                          size="small"
                          title="Go to Dad"
                          :disabled="!form.dadId"
                          @click="goToParent(form.dadId as string | undefined)"
                        />
                        <v-btn
                          v-if="!isCreateMode"
                          class="parent-add-btn"
                          icon="mdi-account-plus"
                          variant="text"
                          color="green"
                          size="small"
                          title="Create New Person"
                          @click="openParentPersonCreate('dadId')"
                        />
                      </div>
                    </div>
                    <div class="primary-grid-mom">
                      <div class="parent-field-row">
                        <PersonField v-model="form.momId" :persons="otherPersons" label="Mom" variant="outlined" />
                        <v-btn
                          v-if="!isCreateMode"
                          class="parent-go-btn"
                          icon="mdi-arrow-right-circle"
                          variant="text"
                          color="primary"
                          size="small"
                          title="Go to Mom"
                          :disabled="!form.momId"
                          @click="goToParent(form.momId as string | undefined)"
                        />
                        <v-btn
                          v-if="!isCreateMode"
                          class="parent-add-btn"
                          icon="mdi-account-plus"
                          variant="text"
                          color="green"
                          size="small"
                          title="Create New Person"
                          @click="openParentPersonCreate('momId')"
                        />
                      </div>
                    </div>
                  </div>
                </v-col>
                <v-col cols="12">
                  <v-textarea
                    density="compact"
                    variant="outlined"
                    v-model="form.note"
                    label="Note"
                    rows="2"
                  />
                </v-col>
              </v-row>

              <template v-if="!isCreateMode">
                <div class="events-header mb-2">
                  <div class="text-subtitle-1 font-weight-bold">Events</div>
                  <v-btn
                    icon="mdi-plus-circle"
                    variant="text"
                    color="green"
                    title="Add Event"
                    @click="openNewEvent"
                  />
                </div>
                <v-table density="compact">
                  <thead>
                    <tr>
                      <th>Date</th>
                      <th>Age</th>
                      <th>Type</th>
                      <th>Person</th>
                      <th>Other</th>
                      <th>Location</th>
                      <th>City</th>
                      <th>State</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr
                      v-for="event in relatedEvents"
                      :key="event.id"
                      class="event-row"
                      @click="openEvent(event.id)"
                    >
                      <td>{{ event.date || '-' }}</td>
                      <td>{{ eventAgeAtDate(event.date as string | undefined) }}</td>
                      <td>{{ event.type || event.category || '-' }}</td>
                      <td>{{ personLabel(event.pId as string) }}</td>
                      <td>{{ personLabel(event.oId as string) }}</td>
                      <td>{{ locationName(event.locId as string) }}</td>
                      <td>{{ locationCity(event.locId as string) }}</td>
                      <td>{{ locationState(event.locId as string) }}</td>
                    </tr>
                    <tr v-if="relatedEvents.length === 0">
                      <td colspan="8">No related events</td>
                    </tr>
                  </tbody>
                </v-table>
              </template>
            </v-col>

            <v-col cols="12" md="2" class="attachments-col pe-0">
              <PersonAttachments v-if="isOpen && !isCreateMode" :person-id="form.id" />
              <div v-else class="text-caption pa-2">Save the person before adding attachments.</div>
              <div v-if="attachmentUrls.length" class="attachments-panel">
                <div class="attachments-title">Existing links</div>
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
      <v-card-title class="modal-title">Delete person?</v-card-title>
      <v-card-text>This action cannot be undone.</v-card-text>
      <v-card-actions>
        <v-spacer />
        <v-btn variant="text" @click="confirmDelete = false">Cancel</v-btn>
        <v-btn color="error" @click="handleDelete">Delete</v-btn>
      </v-card-actions>
    </v-card>
  </v-dialog>

  <v-snackbar v-model="snackbar.show" :color="snackbar.color">
    {{ snackbar.message }}
  </v-snackbar>

  <EventView
    v-model="showEventView"
    :event-id="editingEventId"
    :default-primary-person-id="form.id"
  />

  <PersonView
    v-if="showParentCreatePersonView"
    v-model="showParentCreatePersonView"
    :person-id="null"
    @saved="handleParentPersonCreated"
  />
</template>

<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import PersonField from '../components/PersonField.vue'
import PersonAttachments from '../components/PersonAttachments.vue'
import { useDataStore } from '../stores/data'
import type { Person } from '../types/models'
import EventView from './EventView.vue'

const props = defineProps<{
  modelValue: boolean
  personId?: string | null
}>()

const emit = defineEmits<{
  'update:modelValue': [value: boolean]
  saved: [id: string]
}>()

const dataStore = useDataStore()
const confirmDelete = ref(false)
const snackbar = reactive({ show: false, message: '', color: 'success' })
const showEventView = ref(false)
const editingEventId = ref<string | null>(null)
const showParentCreatePersonView = ref(false)
const parentFieldTarget = ref<'dadId' | 'momId' | null>(null)
const profileImageFailed = ref(false)
const activePersonId = ref<string | null>(props.personId ?? null)

const isOpen = computed({
  get: () => props.modelValue,
  set: (value: boolean) => emit('update:modelValue', value),
})

const isCreateMode = computed(() => !activePersonId.value)

const form = reactive<Person>({
  id: '',
  first_name: '',
  middle_name: '',
  last_name: '',
  nickname: '',
  pic: '',
  attachments: [],
  note: '',
  dob: '',
  dod: '',
  dadId: '',
  momId: '',
})

const attachmentUrls = computed(() => normalizeAttachments(form.attachments))
const profileImageUrl = computed(() => form.pic?.trim() || '')
const hasProfileLink = computed(() => Boolean(profileImageUrl.value))
const embeddableProfileImageUrl = computed(() => toEmbeddableImageUrl(profileImageUrl.value))
const showProfileImage = computed(() => Boolean(embeddableProfileImageUrl.value) && !profileImageFailed.value)
const profilePreviewTitle = computed(() => {
  if (!profileImageUrl.value) {
    return 'No profile image'
  }

  return showProfileImage.value ? profileImageUrl.value : `${profileImageUrl.value} (opens in new tab)`
})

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

function extractGoogleDriveFileId(url: string): string | null {
  const patterns = [
    /drive\.google\.com\/file\/d\/([^/]+)/i,
    /drive\.google\.com\/open\?id=([^&]+)/i,
    /drive\.google\.com\/uc\?.*id=([^&]+)/i,
  ]

  for (const pattern of patterns) {
    const match = pattern.exec(url)
    if (match?.[1]) {
      return match[1]
    }
  }

  return null
}

function toEmbeddableImageUrl(url: string): string {
  if (!url) {
    return ''
  }

  if (isLikelyImageUrl(url)) {
    return url
  }

  const driveFileId = extractGoogleDriveFileId(url)
  if (driveFileId) {
    return `https://drive.google.com/thumbnail?id=${driveFileId}&sz=w1000`
  }

  return ''
}

function isLikelyImageUrl(url: string): boolean {
  if (!url) {
    return false
  }

  if (url.startsWith('data:image/') || url.startsWith('blob:')) {
    return true
  }

  return /\.(avif|gif|jpe?g|png|svg|webp)(\?.*)?$/i.test(url)
}

function handleProfilePreviewClick() {
  if (!profileImageUrl.value) {
    return
  }

  window.open(profileImageUrl.value, '_blank', 'noopener,noreferrer')
}

const relatedEvents = computed(() => {
  if (!form.id) {
    return []
  }
  return dataStore.events
    .filter((event) => event.pId === form.id || event.oId === form.id)
    .sort((left, right) => {
      const leftTime = left.date ? Date.parse(left.date) : Number.POSITIVE_INFINITY
      const rightTime = right.date ? Date.parse(right.date) : Number.POSITIVE_INFINITY
      return leftTime - rightTime
    })
})

const otherPersons = computed(() => dataStore.persons.filter((person) => person.id !== form.id))

function personLabel(personId?: string): string {
  if (!personId) {
    return '-'
  }

  const person = dataStore.persons.find((item) => item.id === personId)
  if (!person) {
    return personId
  }

  return [person.first_name ?? '', person.last_name ?? ''].filter(Boolean).join(' ') || personId
}

function locationCity(locationId?: string): string {
  if (!locationId) {
    return '-'
  }

  const location = dataStore.locations.find((item) => item.id === locationId)
  return location?.city || '-'
}

function locationName(locationId?: string): string {
  if (!locationId) {
    return '-'
  }

  const location = dataStore.locations.find((item) => item.id === locationId)
  return location?.name || '-'
}

function locationState(locationId?: string): string {
  if (!locationId) {
    return '-'
  }

  const location = dataStore.locations.find((item) => item.id === locationId)
  return location?.state || '-'
}

function parseIsoDate(input?: string): Date | null {
  const value = (input ?? '').trim()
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

function calculateAgeAtDate(birthIso?: string, eventIso?: string): number | null {
  const birthDate = parseIsoDate(birthIso)
  const eventDate = parseIsoDate(eventIso)
  if (!birthDate || !eventDate) {
    return null
  }

  let age = eventDate.getUTCFullYear() - birthDate.getUTCFullYear()
  const eventMonth = eventDate.getUTCMonth()
  const birthMonth = birthDate.getUTCMonth()
  const eventDay = eventDate.getUTCDate()
  const birthDay = birthDate.getUTCDate()

  if (eventMonth < birthMonth || (eventMonth === birthMonth && eventDay < birthDay)) {
    age -= 1
  }

  return age >= 0 ? age : null
}

function eventAgeAtDate(eventIso?: string): string {
  const age = calculateAgeAtDate(form.dob as string | undefined, eventIso)
  return age === null ? '-' : String(age)
}

function isValidIsoDate(input?: string): boolean {
  return !input?.trim() || parseIsoDate(input) !== null
}

function validateIsoDateRule(value?: string): true | string {
  return isValidIsoDate(value) || 'Use valid date format YYYY-MM-DD'
}

watch(
  () => [props.personId, props.modelValue],
  () => {
    if (!props.modelValue) return

    activePersonId.value = props.personId ?? null
  },
  { immediate: true },
)

watch(
  () => [activePersonId.value, props.modelValue],
  () => {
    if (!props.modelValue) return

    const existing = activePersonId.value
      ? dataStore.persons.find((person) => person.id === activePersonId.value)
      : undefined

    Object.assign(form, {
      id: existing?.id ?? crypto.randomUUID(),
      first_name: existing?.first_name ?? '',
      middle_name: existing?.middle_name ?? '',
      last_name: existing?.last_name ?? '',
      nickname: existing?.nickname ?? '',
      pic: existing?.pic ?? '',
      attachments: normalizeAttachments(existing?.attachments ?? existing?.Attachments),
      note: (existing?.note as string) ?? '',
      dob: existing?.dob ?? '',
      dod: (existing?.dod as string) ?? '',
      dadId: (existing?.dadId as string) ?? '',
      momId: (existing?.momId as string) ?? '',
    })

    profileImageFailed.value = false
  },
  { immediate: true },
)

async function handleSave() {
  if (!isValidIsoDate(form.dob as string) || !isValidIsoDate(form.dod as string)) {
    snackbar.message = 'Birth and Death must be valid dates in YYYY-MM-DD format'
    snackbar.color = 'error'
    snackbar.show = true
    return
  }

  await dataStore.savePerson({ ...form })
  dataStore.setSelectedPersonId(form.id)
  emit('saved', form.id)
  snackbar.message = 'Person saved'
  snackbar.color = 'success'
  snackbar.show = true
  isOpen.value = false
}

async function handleDelete() {
  if (isCreateMode.value) return
  await dataStore.deletePerson(form.id)
  confirmDelete.value = false
  snackbar.message = 'Person deleted'
  snackbar.color = 'success'
  snackbar.show = true
  isOpen.value = false
}

function openNewEvent() {
  editingEventId.value = null
  showEventView.value = true
}

function openEvent(eventId: string) {
  editingEventId.value = eventId
  showEventView.value = true
}

function goToParent(parentId?: string) {
  const targetId = parentId?.trim()
  if (!targetId) {
    return
  }

  dataStore.setSelectedPersonId(targetId)
  activePersonId.value = targetId
}

function openParentPersonCreate(target: 'dadId' | 'momId') {
  parentFieldTarget.value = target
  showParentCreatePersonView.value = true
}

function handleParentPersonCreated(personId: string) {
  if (parentFieldTarget.value) {
    form[parentFieldTarget.value] = personId
  }

  showParentCreatePersonView.value = false
  parentFieldTarget.value = null
}

const personTitle = computed(() => {
  const first = form.first_name?.trim() || ''
  const middle = form.middle_name?.trim() || ''
  const last = form.last_name?.trim() || ''
  const nickname = form.nickname?.trim() || ''

  const nicknamePart = nickname ? `'${nickname}'` : ''
  const full = [first, middle, nicknamePart, last].filter(Boolean).join(' ').trim()

  return full || 'New Person'
})

watch(isOpen, (open) => {
  if (open) {
    return
  }

  showParentCreatePersonView.value = false
  parentFieldTarget.value = null
})
</script>

<style scoped>
.parent-field-row {
  display: flex;
  align-items: center;
  gap: 4px;
}

.parent-field-row :deep(.v-input) {
  flex: 1 1 auto;
}

.parent-field-row :deep(.v-input__details) {
  display: none;
}

.parent-add-btn {
  align-self: center;
}

.parent-go-btn {
  align-self: center;
}

.person-primary-grid {
  display: grid;
  grid-template-columns: 136px repeat(6, minmax(0, 1fr));
  grid-template-areas:
    'pic first   first   middle middle last  last'
    'pic nickname nickname birth  birth  death death'
    'pic dad     dad     dad    mom   mom   mom';
  gap: 4px 8px;
}

.primary-grid-pic {
  grid-area: pic;
}

.primary-grid-first {
  grid-area: first;
}

.primary-grid-middle {
  grid-area: middle;
}

.primary-grid-last {
  grid-area: last;
}

.primary-grid-nickname {
  grid-area: nickname;
}

.primary-grid-birth {
  grid-area: birth;
}

.primary-grid-death {
  grid-area: death;
}

.primary-grid-dad {
  grid-area: dad;
}

.primary-grid-mom {
  grid-area: mom;
}

.profile-preview {
  width: 136px;
  min-width: 136px;
  min-height: 136px;
  border: 2px solid navy;
  border-radius: 4px;
  background-color: #F7F7F7;
  display: flex;
  align-items: center;
  justify-content: center;
  overflow: hidden;
}

.profile-preview-clickable {
  cursor: pointer;
}

.profile-image {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: cover;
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
  padding-left: 0;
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

.person-title-name {
  font-size: 1rem;
  font-weight: 600;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.person-title-id {
  font-size: 0.72rem;
  font-weight: 400;
  opacity: 0.8;
}

.modal-title {
  background-color: navy;
  color: #FFFFFF;
}

.events-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.event-row {
  cursor: pointer;
}

.compact-form-row :deep(.v-col) {
  padding-top: 2px;
  padding-bottom: 2px;
}

.compact-person-form :deep(.v-input) {
  margin-bottom: 0;
}

.compact-person-form :deep(.v-field__input) {
  min-height: 28px;
}

:deep(.modal-title .v-btn) {
  color: #FFFFFF;
}

:deep(.modal-title .v-icon) {
  color: #FFFFFF;
}
</style>
