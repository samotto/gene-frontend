import { defineConfig } from 'vite'
import { fileURLToPath } from 'node:url'
import vue from '@vitejs/plugin-vue'

export default defineConfig({
  plugins: [vue(), {
    // The simple page, at /josh/hello/ and /josh/bettytest/, and the page a texted question opens, at /josh/answer/, are built only with the josh preview, never with the main site.
    name: 'josh-pages',
    config: ({ base }) => base === '/josh/'
      ? { build: { rollupOptions: { input: ['index.html', 'hello/index.html', 'bettytest/index.html', 'answer/index.html'].map(page => fileURLToPath(new URL('joshtest/' + page, import.meta.url))) } } }
      : undefined,
  }],
})
