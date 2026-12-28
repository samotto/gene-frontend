<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { contentUrl, isImage, noteOn, type FileItem } from './files'
import { hideNote, showNote } from './hover'

/** A file shown under the timeline event it goes with. One kept with a relative opens on its own, since this page only browses its person's files. */
const props = defineProps<{ owner: string, item: FileItem, theirs?: boolean }>()
defineEmits<{ open: [] }>()
const url = ref('')
const picture = computed(() => isImage(props.item))
watch(() => props.item.id, async id => {
  url.value = ''
  if (!picture.value && !props.theirs) return
  try { const got = await contentUrl(props.owner, id); if (id === props.item.id) url.value = got } catch { /* its name still shows */ }
}, { immediate: true })
</script>

<template>
  <component :is="theirs ? 'a' : 'button'" v-bind="theirs ? { href: url || undefined, target: '_blank', rel: 'noopener' } : { type: 'button' }" class="ev-file" :class="{ picture: picture && url }"
    :aria-label="'Open ' + item.filename" :title="noteOn(item) ? undefined : item.filename" @click="theirs || $emit('open')"
    @pointerenter="showNote($event, () => noteOn(item))" @pointerleave="hideNote" @pointerdown="hideNote">
    <img v-if="picture && url" :src="url" alt="" /><template v-else><i class="mdi" :class="picture ? 'mdi-image-outline' : 'mdi-file-document-outline'" /><span>{{ item.filename }}</span></template>
  </component>
</template>
