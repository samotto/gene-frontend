<template>
  <v-dialog v-model="isOpen" max-width="600">
    <v-card>
      <v-card-title class="modal-title d-flex justify-space-between align-center">
        <span>User Profile</span>
        <v-btn icon="mdi-close" variant="text" @click="isOpen = false" />
      </v-card-title>

      <v-card-text>
        <v-text-field density="compact" variant="outlined" label="Email" :model-value="email" readonly class="mb-4" />
        <v-form @submit.prevent="handleResetPassword">
          <v-text-field
            density="compact"
            variant="outlined"
            v-model="newPassword"
            label="New Password"
            type="password"
            autocomplete="new-password"
          />
          <v-text-field
            density="compact"
            variant="outlined"
            v-model="confirmPassword"
            label="Confirm New Password"
            type="password"
            autocomplete="new-password"
          />
          <v-btn type="submit" color="primary" variant="tonal">Reset Password</v-btn>
        </v-form>

        <v-divider class="my-4" />
        <div class="text-subtitle-2">Future Settings</div>
        <div class="text-body-2">Placeholder area for additional user settings.</div>
      </v-card-text>
    </v-card>
  </v-dialog>

  <v-snackbar v-model="snackbar.show" :color="snackbar.color">{{ snackbar.message }}</v-snackbar>
</template>

<script setup lang="ts">
import { computed, reactive, ref } from 'vue'

const props = defineProps<{
  modelValue: boolean
}>()

const emit = defineEmits<{
  'update:modelValue': [value: boolean]
}>()

const isOpen = computed({
  get: () => props.modelValue,
  set: (value: boolean) => emit('update:modelValue', value),
})

const email = ref('test@genefront.local')
const newPassword = ref('')
const confirmPassword = ref('')
const snackbar = reactive({ show: false, message: '', color: 'success' })

function handleResetPassword() {
  if (!newPassword.value.trim()) {
    snackbar.message = 'Enter a new password'
    snackbar.color = 'error'
    snackbar.show = true
    return
  }

  if (!confirmPassword.value.trim()) {
    snackbar.message = 'Confirm your new password'
    snackbar.color = 'error'
    snackbar.show = true
    return
  }

  if (newPassword.value !== confirmPassword.value) {
    snackbar.message = 'Passwords do not match'
    snackbar.color = 'error'
    snackbar.show = true
    return
  }

  newPassword.value = ''
  confirmPassword.value = ''
  snackbar.message = 'Password reset (mock)'
  snackbar.color = 'success'
  snackbar.show = true
}
</script>

<style scoped>
.modal-title {
  background-color: navy;
  color: #FFFFFF;
}

:deep(.modal-title .v-btn) {
  color: #FFFFFF;
}

:deep(.modal-title .v-icon) {
  color: #FFFFFF;
}
</style>
