import { defineConfig, devices } from '@playwright/test'

// End-to-end tests for the made-up family. They run on a build of the site that is served from this
// machine, and tests/gene.ts refuses every request to anywhere else, so no real family can be touched.
const port = 4173
export default defineConfig({
  testDir: 'tests',
  timeout: 30_000,
  expect: { timeout: 7_000 },
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['github'], ['list']] : 'list',
  use: {
    baseURL: `http://127.0.0.1:${port}`,
    trace: 'retain-on-failure',
    // Browsers that are already installed can be used by naming one here.
    launchOptions: process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {},
  },
  projects: [
    { name: 'computer', use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 800 } } },
    { name: 'phone', use: { ...devices['Pixel 7'] } },
  ],
  webServer: {
    command: `npm run build:test && npx vite preview --outDir dist/test --port ${port} --strictPort --host 127.0.0.1`,
    url: `http://127.0.0.1:${port}/joshtest/`,
    reuseExistingServer: !process.env.CI,
    timeout: 180_000,
  },
})
