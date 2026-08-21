<template>
  <v-dialog v-model="isOpen" max-width="560">
    <v-card>
      <v-card-title class="modal-title d-flex justify-space-between align-center">
        <span>Sign Up</span>
        <v-btn icon="mdi-close" variant="text" @click="isOpen = false" />
      </v-card-title>

      <v-card-text>
        <v-form @submit.prevent="handleCreate">
          <v-text-field
            density="compact"
            variant="outlined"
            v-model="email"
            label="Email"
            type="email"
            autocomplete="email"
          />
          <v-text-field
            density="compact"
            variant="outlined"
            v-model="password"
            label="Password"
            type="password"
            autocomplete="new-password"
          />
          <v-text-field
            density="compact"
            variant="outlined"
            v-model="confirmPassword"
            label="Confirm Password"
            type="password"
            autocomplete="new-password"
          />
          <v-btn type="submit" color="primary">Create Account</v-btn>
        </v-form>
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

const email = ref('')
const password = ref('')
const confirmPassword = ref('')
const snackbar = reactive({ show: false, message: '', color: 'success' })

function handleCreate() {
  if (!email.value.trim() || !password.value.trim()) {
    snackbar.message = 'Email and password are required'
    snackbar.color = 'error'
    snackbar.show = true
    return
  }

  if (password.value !== confirmPassword.value) {
    snackbar.message = 'Passwords do not match'
    snackbar.color = 'error'
    snackbar.show = true
    return
  }

  email.value = ''
  password.value = ''
  confirmPassword.value = ''
  snackbar.message = 'Account created (mock)'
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

:deep(.modal-title .v-btn) {
  color: #FFFFFF;
}

:deep(.modal-title .v-icon) {
  color: #FFFFFF;
}
</style>
