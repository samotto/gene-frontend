<script setup lang="ts">
// A choice that reads as part of the sentence: the words are plain text with an invisible menu over them.
defineOptions({ inheritAttrs: false })
defineProps<{ label: string, blank?: boolean, options: [value: string, label: string][] }>()
const value = defineModel<string>({ required: true })
</script>

<template>
  <span class="ed pick" :class="{ blank }">{{ label }}<select v-bind="$attrs" v-model="value">
    <option v-for="[id, text] in options" :key="id" :value="id">{{ text }}</option>
  </select></span>
</template>
