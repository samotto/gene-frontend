<template>
  <router-view v-slot="{ Component }">
    <component :is="Component" v-if="isLoginRoute" />
    <AppShell v-else>
      <HomeView />
    </AppShell>
  </router-view>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import AppShell from './components/AppShell.vue'
import HomeView from './views/HomeView.vue'

const route = useRoute()

const isLoginRoute = computed(() => route.path === '/login')
</script>
