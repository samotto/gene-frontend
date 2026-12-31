import { expect, openTree, test } from './gene'
import type { Page } from '@playwright/test'

// Gene HQ is the administrators' one list, where every item is tagged Task, Feature or Question. On the made-up family it is a preview
// that lives in the browser, reached through the Admin preview of the accounts screen.
async function openHq(page: Page) {
  await openTree(page)
  const more = page.getByRole('button', { name: 'More' })
  if (await more.isVisible()) await more.click()
  await page.getByRole('button', { name: 'Manage family users' }).click()
  await page.getByRole('button', { name: 'Preview Admin' }).click()
  await page.getByRole('button', { name: 'Gene HQ' }).click()
  await expect(page.getByRole('heading', { name: 'Gene HQ' })).toBeVisible()
}
const stored = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem(Object.keys(localStorage).find(k => k.endsWith(':hq'))!) || '[]') as Record<string, any>[])
const add = async (page: Page, text: string, tag?: string) => {
  if (tag) await page.getByLabel('Tag for the new item').selectOption({ label: tag })
  await page.getByLabel('What to add').fill(text); await page.locator('.hq-add button').click()
}
const show = (page: Page, tag: string) => page.locator('.hq-filter.tags button', { hasText: tag }).click()
// Found by its own words: a row also holds the names of the features it could belong to.
const row = (page: Page, text: string) => page.locator('.hq-row', { has: page.locator('.hq-words', { hasText: text }) })

test('HQ starts empty, and a task can be added, given to someone, changed, checked off and brought back', async ({ page }) => {
  await openHq(page)
  await expect(page.locator('.hq-empty')).toHaveText('Nothing here yet. Add the first thing above.')
  await add(page, 'Try an invite on a phone')
  await expect(row(page, 'Try an invite').locator('.hq-tag')).toHaveText('Task')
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
  await add(page, 'Answer a question tile', 'Feature')
  await row(page, 'Answer a question tile').locator('.hq-words').click()
  await expect(page.locator('.hq-prog')).toContainText('Nothing in it yet')
  await add(page, 'Design the tile')
  await add(page, 'Which question shows first?', 'Question')
  await row(page, 'Design the tile').getByRole('checkbox').click()
  await expect(page.locator('.hq-prog')).toContainText('1 of 2 done')

  // Writing an answer checks the question off.
  await row(page, 'Which question').getByRole('button', { name: 'Answer' }).click()
  await page.getByPlaceholder('Write the answer here').fill('The oldest one.')
  await page.getByRole('button', { name: 'Save' }).click()
  await expect(page.locator('.hq-prog')).toContainText('2 of 2 done')

  // A task made on its own can be put in the feature afterwards.
  await page.locator('.hq-back').click()
  await row(page, 'Loose task').locator('select.hq-chip').selectOption({ label: 'Answer a question tile' })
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

test('everything is in one list, and a tag shows only its own items', async ({ page }) => {
  await openHq(page)
  await add(page, 'Fix the invite text')
  await add(page, 'Birthday reminders', 'Feature')
  await add(page, 'Who gets reminders?', 'Question')
  await expect(page.locator('.hq-sec .hq-row')).toHaveCount(3)
  await expect(page.locator('.hq-filter.tags button').first()).toContainText('All 3')

  await show(page, 'Features')
  await expect(page.locator('.hq-sec .hq-row')).toHaveCount(1)
  await expect(row(page, 'Birthday reminders')).toBeVisible()
  // Tapping the tag on an item does the same as the buttons at the top.
  await show(page, 'All')
  await row(page, 'Who gets reminders?').locator('.hq-tag').click()
  await expect(page.locator('.hq-sec .hq-row')).toHaveCount(1)
  // What is added while one tag is showing gets that tag.
  await add(page, 'Should it text or email?')
  expect((await stored(page)).at(-1)).toMatchObject({ kind: 'question', text: 'Should it text or email?' })

  await show(page, 'All')
  await page.locator('.hq-sort').click()
  await expect(page.locator('.hq-sec .hq-row .hq-tag')).toHaveText(['Task', 'Feature', 'Question', 'Question'])
})

test('an address ending in #hq opens HQ directly, and Back returns to the tree', async ({ page }) => {
  await page.goto('/joshtest/#hq')
  await expect(page.getByRole('heading', { name: 'Gene HQ' })).toBeVisible()
  await page.getByRole('button', { name: 'Back' }).click()
  await expect(page.getByRole('button', { name: /^In focus/ })).toBeVisible()
  expect(page.url()).not.toContain('#hq')
})
