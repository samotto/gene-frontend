<script setup lang="ts">
import { computed, ref } from 'vue'
import type { Person } from '../src/types/models'
import { initials, name } from './names'

const props = defineProps<{ person: Person }>()
const loaded = ref('')
const photo = computed(() => {
  const url = props.person.pic?.trim()
  if (!url) return ''
  const drive = url.match(/^https:\/\/drive\.google\.com\/(?:file\/d\/|(?:open|uc)\?id=)([\w-]+)/)
  if (drive) return 'https://drive.google.com/thumbnail?sz=w200&id=' + drive[1]
  if (!/^https:\/\//i.test(url) && !url.startsWith('data:image/')) return ''
  return url.replace(/^https:\/\/github\.com\/([^/]+\/[^/]+)\/blob\//, 'https://raw.githubusercontent.com/$1/')
})
</script>

<template>
  <span class="avatar" aria-hidden="true">
    {{ initials(name(person)) }}
    <img v-if="photo" :key="photo" :src="photo" :class="{ loaded: loaded === photo }"
      referrerpolicy="no-referrer" alt="" @load="loaded = photo" @error="loaded = ''" />
  </span>
</template>
