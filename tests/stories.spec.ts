import { expect, openPerson, person, test } from './gene'

test('a story written on a person’s page is saved and can be read again', async ({ page }) => {
  await openPerson(page, 'Peter Lindqvist')
  await page.locator('.profile-stories').click()
  await page.getByRole('button', { name: 'Tell a story' }).click()
  await page.getByRole('textbox', { name: 'Story title' }).fill('the borrowed bicycle')
  await page.getByRole('textbox', { name: 'The story' }).fill('He rode it to the lake and walked home.')
  await page.getByRole('button', { name: 'Save story' }).click()

  await expect(page.locator('.st-sheet h2')).toHaveText('The story of the borrowed bicycle')
  await expect(page.locator('.st-by')).toContainText('Told by Amara Lindqvist')
  const stories = (await person(page, 'Peter', 'Lindqvist'))!.stories as { title: string, text: string }[]
  expect(stories).toContainEqual(expect.objectContaining({ title: 'the borrowed bicycle', text: 'He rode it to the lake and walked home.' }))

  await page.reload()
  await openPerson(page, 'Peter Lindqvist')
  await page.locator('.profile-stories').click()
  await page.locator('.st-cover', { hasText: 'the borrowed bicycle' }).click()
  await expect(page.locator('.st-text')).toHaveText('He rode it to the lake and walked home.')
  await page.keyboard.press('Escape')
  await expect(page.locator('.st-shelf')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.locator('.pf-timeline')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.locator('.pf-who')).toHaveCount(0)
})

test('a story’s “Told by” follows the teller’s name as it is now', async ({ page }) => {
  await openPerson(page, 'Peter Lindqvist')
  await page.locator('.profile-stories').click()
  await page.getByRole('button', { name: 'Tell a story' }).click()
  await page.getByRole('textbox', { name: 'Story title' }).fill('the kite')
  await page.getByRole('textbox', { name: 'The story' }).fill('It never came down.')
  await page.getByRole('button', { name: 'Save story' }).click()
  await expect(page.locator('.st-by')).toContainText('Told by Amara Lindqvist')
  const amara = (await person(page, 'Amara', 'Lindqvist'))!
  const kite = ((await person(page, 'Peter', 'Lindqvist'))!.stories as { title: string, by: string, by_id?: string }[]).find(s => s.title === 'the kite')!
  expect(kite.by_id).toBe(amara.id)

  // The teller's name changes, and so does a second story that only has a nickname typed on it.
  await page.evaluate(id => {
    const key = Object.keys(localStorage).find(k => k.endsWith(':test-family:v3'))!
    const family = JSON.parse(localStorage.getItem(key)!)
    const teller = family.persons.find((p: { id: string }) => p.id === id)
    Object.assign(teller, { first_name: 'Amelia', nickname: 'Amy' })
    const peter = family.persons.find((p: { first_name: string, last_name: string }) => p.first_name === 'Peter' && p.last_name === 'Lindqvist')
    peter.stories.push({ id: crypto.randomUUID(), title: 'the canoe', by: 'Amy Lindqvist', date: '2026-12-01', text: 'It sank.' })
    localStorage.setItem(key, JSON.stringify(family))
  }, amara.id)
  await page.reload()
  await openPerson(page, 'Peter Lindqvist')
  await page.locator('.profile-stories').click()
  await expect(page.locator('.st-cover', { hasText: 'the kite' })).toContainText('Told by Amelia Lindqvist')
  await expect(page.locator('.st-cover', { hasText: 'the canoe' })).toContainText('Told by Amelia Lindqvist')
})
