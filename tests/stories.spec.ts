import { expect, openPerson, person, test } from './gene'

test('a story written on a person’s page is saved and can be read again', async ({ page }) => {
  await openPerson(page, 'Peter Lindqvist')
  await page.locator('.person-switch button', { hasText: 'Stories' }).click()
  await page.locator('textarea[name=story-start]').fill('the borrowed bicycle')
  await page.getByRole('button', { name: 'Start it' }).click()
  await page.getByRole('textbox', { name: 'The story' }).fill('He rode it to the lake and walked home.')
  await page.getByRole('button', { name: 'Save story' }).click()

  await expect(page.locator('.st-sheet h2')).toHaveText('The story of the borrowed bicycle')
  await expect(page.locator('.st-by')).toContainText('Told by Amara Lindqvist')
  const stories = (await person(page, 'Peter', 'Lindqvist'))!.stories as { title: string, text: string }[]
  expect(stories).toContainEqual(expect.objectContaining({ title: 'the borrowed bicycle', text: 'He rode it to the lake and walked home.' }))

  await page.reload()
  await openPerson(page, 'Peter Lindqvist')
  await page.locator('.person-switch button', { hasText: 'Stories' }).click()
  await page.locator('.st-cover', { hasText: 'the borrowed bicycle' }).click()
  await expect(page.locator('.st-text')).toHaveText('He rode it to the lake and walked home.')
})
