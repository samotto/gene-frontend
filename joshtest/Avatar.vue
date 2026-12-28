<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import type { Person } from '../src/types/models'
import { initials, name } from './names'
import { contentUrl, photoNote } from './files'
import { hideNote, showNote } from './hover'

const props = defineProps<{ person: Person }>()
const loaded = ref('')
// A photo chosen from the person's files is fetched with the signed-in session.
const own = ref('')
watch(() => [props.person.id, props.person.photo_id] as const, async ([id, file]) => {
  own.value = ''
  if (!file) return
  try { const url = await contentUrl(id, String(file)); if (props.person.id === id && props.person.photo_id === file) own.value = url } catch { /* fall back to initials */ }
}, { immediate: true })
const photo = computed(() => {
  if (own.value) return own.value
  if (props.person.photo_id) return ''
  const url = props.person.pic?.trim()
  if (!url) return ''
  const drive = url.match(/^https:\/\/drive\.google\.com\/(?:file\/d\/|(?:open|uc)\?id=)([\w-]+)/)
  if (drive) return 'https://drive.google.com/thumbnail?sz=w200&id=' + drive[1]
  if (!/^https:\/\//i.test(url) && !url.startsWith('data:image/')) return ''
  return url.replace(/^https:\/\/github\.com\/([^/]+\/[^/]+)\/blob\//, 'https://raw.githubusercontent.com/$1/')
})
const hover = (event: PointerEvent) => { if (own.value) showNote(event, () => photoNote(props.person.id, String(props.person.photo_id))) }
onBeforeUnmount(() => { if (own.value) hideNote() })
</script>

<template>
  <span class="avatar" aria-hidden="true" @pointerenter="hover" @pointerleave="hideNote" @pointerdown="hideNote">
    {{ initials(name(person)) }}
    <img v-if="photo" :key="photo" :src="photo" :class="{ loaded: loaded === photo }"
      referrerpolicy="no-referrer" alt="" @load="loaded = photo" @error="loaded = ''" />
  </span>
</template>
