import { defineConfig } from 'vite'
import { fileURLToPath } from 'node:url'
import vue from '@vitejs/plugin-vue'

export default defineConfig({
  plugins: [vue(), {
    // The simple page, at /josh/hello/ and /josh/bettytest/, is built only with the josh preview, never with the main site.
    name: 'josh-pages',
    config: ({ base }) => base === '/josh/'
      ? { build: { rollupOptions: { input: ['index.html', 'hello/index.html', 'bettytest/index.html'].map(page => fileURLToPath(new URL('joshtest/' + page, import.meta.url))) } } }
      : undefined,
  }],
})
