import { defineConfig } from 'vite'
import { fileURLToPath } from 'node:url'
import vue from '@vitejs/plugin-vue'

export default defineConfig({
  plugins: [vue(), {
    // Publish the public invitation destinations with the homepage and Josh preview.
    name: 'josh-pages',
    config: ({ base }) => base === '/josh/' || base === '/'
      ? { build: { rollupOptions: { input: ['index.html', 'hello/index.html', 'answer/index.html', ...(base === '/josh/' ? ['bettytest/index.html'] : [])].map(page => fileURLToPath(new URL('joshtest/' + page, import.meta.url))) } } }
      : undefined,
  }],
})
