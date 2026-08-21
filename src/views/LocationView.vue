<template>
  <v-dialog v-model="isOpen" max-width="900">
    <v-card>
      <v-card-title class="modal-title d-flex justify-space-between align-center">
        <span>{{ isCreateMode ? 'New Location' : 'Location Details' }}</span>
        <div class="d-flex align-center ga-2">
          <div class="location-title-id">{{ form.id }}</div>
          <v-btn icon="mdi-close" variant="text" @click="isOpen = false" />
        </div>
      </v-card-title>

      <v-card-text>
        <v-form @submit.prevent="handleSave">
          <v-row>
            <v-col cols="12" md="6">
              <v-text-field density="compact" variant="outlined" v-model="form.name" label="Name" />
            </v-col>
            <v-col cols="12" md="6">
              <v-text-field density="compact" variant="outlined" v-model="form.address1" label="Address 1" />
            </v-col>
            <v-col cols="12" md="6">
              <v-text-field density="compact" variant="outlined" v-model="form.address2" label="Address 2" />
            </v-col>
            <v-col cols="12" md="4">
              <v-text-field density="compact" variant="outlined" v-model="form.city" label="City" />
            </v-col>
            <v-col cols="12" md="4">
              <v-combobox
                density="compact"
                variant="outlined"
                v-model="form.state"
                :items="usStateItems"
                label="State"
                clearable
              />
            </v-col>
            <v-col cols="12" md="4">
              <v-text-field density="compact" variant="outlined" v-model="form.zip" label="Zip" />
            </v-col>
          </v-row>

          <div class="text-subtitle-2 mb-2">Events Using This Location</div>
          <v-table density="compact">
            <thead>
              <tr>
                <th>Date</th>
                <th>Type</th>
                <th>pId</th>
                <th>oId</th>
                <th>City</th>
                <th>State</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="event in relatedEvents" :key="event.id">
                <td>{{ event.date || '-' }}</td>
                <td>{{ event.type || '-' }}</td>
                <td>{{ personLabel(event.pId as string) }}</td>
                <td>{{ personLabel(event.oId as string) }}</td>
                <td>{{ locationCity(event.locId as string) }}</td>
                <td>{{ locationState(event.locId as string) }}</td>
              </tr>
              <tr v-if="relatedEvents.length === 0">
                <td colspan="6">No related events</td>
              </tr>
            </tbody>
          </v-table>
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
      <v-card-title class="modal-title">Delete location?</v-card-title>
      <v-card-text>This action cannot be undone.</v-card-text>
      <v-card-actions>
        <v-spacer />
        <v-btn variant="text" @click="confirmDelete = false">Cancel</v-btn>
        <v-btn color="error" @click="handleDelete">Delete</v-btn>
      </v-card-actions>
    </v-card>
  </v-dialog>

  <v-snackbar v-model="snackbar.show" :color="snackbar.color">{{ snackbar.message }}</v-snackbar>
</template>

<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import { useDataStore } from '../stores/data'
import type { Location } from '../types/models'

const props = defineProps<{
  modelValue: boolean
  locationId?: string | null
}>()

const emit = defineEmits<{
  'update:modelValue': [value: boolean]
  saved: [id: string]
}>()

const dataStore = useDataStore()
const confirmDelete = ref(false)
const snackbar = reactive({ show: false, message: '', color: 'success' })

const isOpen = computed({
  get: () => props.modelValue,
  set: (value: boolean) => emit('update:modelValue', value),
})

const isCreateMode = computed(() => !props.locationId)

const form = reactive<Location>({
  id: '',
  name: '',
  address1: '',
  address2: '',
  city: '',
  state: '',
  zip: '',
})

const usStateItems = [
  'AL - Alabama',
  'AK - Alaska',
  'AZ - Arizona',
  'AR - Arkansas',
  'CA - California',
  'CO - Colorado',
  'CT - Connecticut',
  'DE - Delaware',
  'FL - Florida',
  'GA - Georgia',
  'HI - Hawaii',
  'ID - Idaho',
  'IL - Illinois',
  'IN - Indiana',
  'IA - Iowa',
  'KS - Kansas',
  'KY - Kentucky',
  'LA - Louisiana',
  'ME - Maine',
  'MD - Maryland',
  'MA - Massachusetts',
  'MI - Michigan',
  'MN - Minnesota',
  'MS - Mississippi',
  'MO - Missouri',
  'MT - Montana',
  'NE - Nebraska',
  'NV - Nevada',
  'NH - New Hampshire',
  'NJ - New Jersey',
  'NM - New Mexico',
  'NY - New York',
  'NC - North Carolina',
  'ND - North Dakota',
  'OH - Ohio',
  'OK - Oklahoma',
  'OR - Oregon',
  'PA - Pennsylvania',
  'RI - Rhode Island',
  'SC - South Carolina',
  'SD - South Dakota',
  'TN - Tennessee',
  'TX - Texas',
  'UT - Utah',
  'VT - Vermont',
  'VA - Virginia',
  'WA - Washington',
  'WV - West Virginia',
  'WI - Wisconsin',
  'WY - Wyoming',
]

const relatedEvents = computed(() => {
  if (!form.id) return []
  return dataStore.events.filter((event) => event.locId === form.id)
})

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

function locationState(locationId?: string): string {
  if (!locationId) {
    return '-'
  }

  const location = dataStore.locations.find((item) => item.id === locationId)
  return location?.state || '-'
}

watch(
  () => [props.locationId, props.modelValue],
  () => {
    if (!props.modelValue) return

    const existing = props.locationId
      ? dataStore.locations.find((location) => location.id === props.locationId)
      : undefined

    Object.assign(form, {
      id: existing?.id ?? crypto.randomUUID(),
      name: existing?.name ?? '',
      address1: existing?.address1 ?? '',
      address2: existing?.address2 ?? '',
      city: existing?.city ?? '',
      state: existing?.state ?? '',
      zip: existing?.zip ?? '',
    })
  },
  { immediate: true },
)

async function handleSave() {
  await dataStore.saveLocation({ ...form })
  emit('saved', form.id)
  snackbar.message = 'Location saved'
  snackbar.color = 'success'
  snackbar.show = true
  isOpen.value = false
}

async function handleDelete() {
  if (isCreateMode.value) return
  await dataStore.deleteLocation(form.id)
  confirmDelete.value = false
  snackbar.message = 'Location deleted'
  snackbar.color = 'success'
  snackbar.show = true
  isOpen.value = false
}
</script>

<style scoped>
.modal-title {
  background-color: navy;
  color: #FFFFFF;
}

.location-title-id {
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
