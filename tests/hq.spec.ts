import { expect, openTree, test } from './gene'
import type { Page } from '@playwright/test'

// Gene HQ is the administrators' list of tasks, features and questions. On the made-up family it is a preview
// that lives in the browser, reached through the Admin preview of the accounts screen.
async function openHq(page: Page) {
  await openTree(page)
  const more = page.getByRole('button', { name: 'More' })
  if (await more.isVisible()) await more.click()
  await page.getByRole('button', { name: 'Manage family users' }).click()
  await page.getByRole('button', { name: 'Preview Admin' }).click()
  await page.getByRole('button', { name: 'Gene HQ' }).click()
  await expect(page.getByRole('heading', { name: 'Tasks' })).toBeVisible()
}
const stored = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem(Object.keys(localStorage).find(k => k.endsWith(':hq'))!) || '[]') as Record<string, any>[])
const add = async (page: Page, text: string) => { await page.getByLabel('What to add').last().fill(text); await page.locator('.hq-add button').click() }
const row = (page: Page, text: string) => page.locator('.hq-row', { hasText: text })

test('HQ starts empty, and a task can be added, given to someone, changed, checked off and brought back', async ({ page }) => {
  await openHq(page)
  await expect(page.locator('.hq-empty')).toHaveText('No tasks yet. Add the first one above.')
  await add(page, 'Try an invite on a phone')
  await row(page, 'Try an invite').locator('.hq-chip').first().click()
  await expect(row(page, 'Try an invite').locator('.hq-chip').first()).toHaveText('Amara')
  await row(page, 'Try an invite').locator('.hq-words').click()
  await page.getByLabel('Change the words').fill('Try an invite on a real phone')
  await page.getByRole('button', { name: 'Save' }).click()
  await row(page, 'real phone').getByRole('checkbox').click()
  await expect(page.locator('details summary')).toContainText('Done 1')
  expect((await stored(page))[0]).toMatchObject({ kind: 'task', text: 'Try an invite on a real phone', who: 0, done: true })
  await page.locator('.hq-toast button').click()
  await expect(row(page, 'real phone').getByRole('checkbox')).toHaveAttribute('aria-checked', 'false')
})

test('a feature opens like a small project, and deleting it keeps what was inside', async ({ page }) => {
  await openHq(page)
  await add(page, 'Loose task')
  await page.locator('.hq-tabs button', { hasText: 'Features' }).click()
  await add(page, 'Answer a question tile')
  await row(page, 'Answer a question tile').locator('.hq-words').click()
  await expect(page.locator('.hq-prog')).toContainText('Nothing in it yet')
  await add(page, 'Design the tile')
  await page.locator('.hq-add select').selectOption('question')
  await add(page, 'Which question shows first?')
  await row(page, 'Design the tile').getByRole('checkbox').click()
  await expect(page.locator('.hq-prog')).toContainText('1 of 2 done')

  // Writing an answer checks the question off.
  await row(page, 'Which question').getByRole('button', { name: 'Answer' }).click()
  await page.getByPlaceholder('Write the answer here').fill('The oldest one.')
  await page.getByRole('button', { name: 'Save' }).click()
  await expect(page.locator('.hq-prog')).toContainText('2 of 2 done')

  // A task made on its own can be put in the feature afterwards.
  await page.locator('.hq-tabs button', { hasText: 'Tasks' }).click()
  await row(page, 'Loose task').locator('select.hq-chip').selectOption({ label: 'Answer a question tile' })
  await page.locator('.hq-tabs button', { hasText: 'Features' }).click()
  await expect(row(page, 'Answer a question tile').locator('.hq-count')).toHaveText('2 of 3 done')

  await row(page, 'Answer a question tile').locator('.hq-chip.quiet').click()
  await page.getByRole('button', { name: 'Delete' }).click()
  await expect(page.locator('.hq-toast')).toContainText('Its 3 items were kept.')
  const left = await stored(page)
  expect(left.map(i => i.kind).sort()).toEqual(['question', 'task', 'task'])
  expect(left.every(i => i.feature_id === null)).toBe(true)
  await page.locator('.hq-toast button').click()
  await expect(row(page, 'Answer a question tile').locator('.hq-count')).toHaveText('2 of 3 done')
})

test('an address ending in #hq opens HQ directly, and Back returns to the tree', async ({ page }) => {
  await page.goto('/joshtest/#hq')
  await expect(page.getByRole('heading', { name: 'Gene HQ' })).toBeVisible()
  await page.getByRole('button', { name: 'Back' }).click()
  await expect(page.getByRole('button', { name: /^In focus/ })).toBeVisible()
  expect(page.url()).not.toContain('#hq')
})
