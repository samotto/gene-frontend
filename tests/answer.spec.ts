import { expect, openPerson, person, tap, test } from './gene'
import type { Page } from '@playwright/test'

/** Asks someone for a story from their page in the tree and returns the link they would be texted. */
async function ask(page: Page, name: string, question: string) {
  await openPerson(page, name)
  await page.locator('.person-switch button', { hasText: 'Stories' }).click()
  await page.locator('.as-card').click()
  await page.locator('textarea[name=ask]').fill(question)
  await page.locator('.as button[type=submit]').click()
  await expect(page.getByRole('heading', { name: 'Test link ready' })).toBeVisible()
  return (await page.locator('.as a.pill').getAttribute('href'))!
}
async function write(answer: Page, words: string) {
  const type = answer.locator('button:visible', { hasText: 'I’d rather type' })
  // Where the browser can listen, talking is offered first.
  await expect(type.or(answer.locator('#text'))).toBeVisible()
  if (await type.isVisible()) await type.click()
  await answer.locator('#text').fill(words)
  await tap(answer, 'Next')
  await tap(answer, 'Keep it')
}

test('a texted question can be answered without signing in, and the answer becomes a story', async ({ page }) => {
  const link = await ask(page, 'Peter Lindqvist', 'your first car')
  expect(new URL(link).pathname).toBe('/answer/')

  const answer = await page.context().newPage()
  await answer.goto(link)
  await expect(answer.locator('h1')).toContainText('your first car')
  await write(answer, 'A green Volvo that never started in winter.')
  await tap(answer, 'No, send my story')
  await expect(answer.locator('h1')).toHaveText('Thank you. Amara has your story.')

  const peter = await person(answer, 'Peter', 'Lindqvist')
  expect(peter!.stories).toContainEqual(expect.objectContaining({ text: 'A green Volvo that never started in winter.', by: 'Peter Lindqvist' }))

  // The link has been used up.
  await answer.reload()
  await expect(answer.locator('h1')).toHaveText('This question isn’t open any more.')

  await openPerson(page, 'Peter Lindqvist')
  await page.locator('.person-switch button', { hasText: 'Stories' }).click()
  await page.locator('.st-cover', { hasText: 'first car' }).click()
  await expect(page.locator('.st-text')).toHaveText('A green Volvo that never started in winter.')
  await expect(page.locator('.st-asked')).toContainText('asked')
})

test('a relative can decline a question, and nothing is added', async ({ page }) => {
  const link = await ask(page, 'Peter Lindqvist', 'your first car')
  const before = (await person(page, 'Peter', 'Lindqvist'))?.stories ?? []
  const answer = await page.context().newPage()
  await answer.goto(link)
  await tap(answer, 'I’d rather not')
  await tap(answer, 'Yes, leave it')
  await expect(answer.locator('h1')).toHaveText('That’s all right.')
  expect((await person(answer, 'Peter', 'Lindqvist'))?.stories ?? []).toEqual(before)

  await openPerson(page, 'Peter Lindqvist')
  await page.locator('.person-switch button', { hasText: 'Stories' }).click()
  await expect(page.locator('.as-waiting')).toContainText('Peter would rather not tell this one')
})

test('an answer that was typed is still there if the page is closed before sending', async ({ page }) => {
  const link = await ask(page, 'Peter Lindqvist', 'your first car')
  const answer = await page.context().newPage()
  await answer.goto(link)
  await write(answer, 'A green Volvo.')
  await answer.reload()
  await expect(answer.locator('h1')).toContainText('your first car')
  const type = answer.locator('button:visible', { hasText: 'I’d rather type' })
  if (await type.isVisible()) await type.click()
  else await tap(answer, 'Next')
  await expect(answer.locator('#text')).toHaveValue('A green Volvo.')
})

test('a made-up or mistyped question link opens nothing', async ({ page }) => {
  await page.goto('/answer/?test#' + 'ab'.repeat(32))
  await expect(page.locator('h1')).toHaveText('This question isn’t open any more.')
})
