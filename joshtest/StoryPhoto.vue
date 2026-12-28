<script setup lang="ts">
import { ref, watch } from 'vue'
import { contentUrl } from './files'
import { missing } from './stories'

const props = defineProps<{ owner: string, id: string }>()
const url = ref('')
watch(() => [props.owner, props.id], async () => {
  const id = props.id
  url.value = ''
  try { const got = await contentUrl(props.owner, id); if (id === props.id) url.value = got } catch { missing.add(id) }
}, { immediate: true })
</script>

<template><span class="st-photo"><img v-if="url" :src="url" alt="" @error="missing.add(id)" /></span></template>
