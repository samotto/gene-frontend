<script setup lang="ts">
import { onMounted, ref, watch } from 'vue'

// Text that can be typed over where it stands. It is the page's own text made editable, not a field
// drawn to look like it, so it wraps and sits exactly as it does when reading.
const props = defineProps<{ name: string, label?: string, placeholder: string, multiline?: boolean, invalid?: boolean }>()
const text = defineModel<string>({ required: true })
const el = ref<HTMLElement>()
const read = () => (props.multiline ? el.value!.innerText : el.value!.innerText.replace(/\s*\n\s*/g, ' ')).replace(/\u00a0/g, ' ')
function typed() {
  const now = read()
  // Browsers leave a stray line break behind when the last letter goes, which would hide the placeholder.
  if (!now.trim()) el.value!.textContent = ''
  text.value = now.trim() ? now : ''
}
function paste(event: ClipboardEvent) {
  if (el.value!.contentEditable === 'plaintext-only') return
  event.preventDefault()
  document.execCommand('insertText', false, event.clipboardData?.getData('text/plain') ?? '')
}
onMounted(() => {
  el.value!.textContent = text.value
  try { el.value!.contentEditable = 'plaintext-only' } catch { el.value!.contentEditable = 'true' }
})
watch(text, now => { if (el.value && read() !== now && now !== el.value.textContent) el.value.textContent = now })
</script>

<template>
  <span ref="el" class="ed" role="textbox" :data-name="name" :data-hint="placeholder" :aria-label="label" :aria-multiline="multiline" :aria-invalid="invalid || undefined"
    :spellcheck="Boolean(multiline)" @input="typed" @paste="paste" />
</template>
