import { bar, expect, family, openPerson, openTree, person, test } from './gene'

test('the tree draws the made-up family', async ({ page }) => {
  await openTree(page)
  await expect(page.getByRole('heading', { name: 'Family tree' })).toBeAttached()
  await expect(page.getByRole('button', { name: /^In focus .*Amara Lindqvist/ })).toBeVisible()
  await expect(page.getByRole('button', { name: /^Parent .*Peter Lindqvist/ })).toBeVisible()
  // Nothing is stored until the first save, so the family is read from what the page drew.
  await expect(page.locator('article')).not.toHaveCount(0)
})

test('pointing at someone lights their close family and fades the rest', async ({ page, isMobile }) => {
  test.skip(isMobile, 'there is no mouse on a phone')
  await openTree(page)
  await page.getByRole('button', { name: /^Parent .*Peter Lindqvist/ }).hover()
  await expect(page.locator('article.hot')).toContainText('Peter Lindqvist')
  await expect(page.locator('article.lit', { hasText: 'Amara Lindqvist' })).toBeVisible()
  await expect(page.locator('.veil')).toHaveClass(/on/)
  // The light stays on while the mouse crosses the gap to the next card, then moves to it.
  await page.getByRole('button', { name: /^Parent .*Grace Okonkwo/ }).hover()
  await expect(page.locator('article.hot')).toContainText('Grace Okonkwo')
  await page.mouse.move(2, 400)
  await expect(page.locator('.veil')).not.toHaveClass(/on/)
})

test('an edit to a person is saved, keeps everything else, and is there after reloading', async ({ page }) => {
  await openPerson(page, 'Dorothy Ashgrove')
  await bar(page, 'Edit').click()
  await page.getByRole('textbox', { name: 'Nickname' }).fill('Dottie')
  await page.getByRole('textbox', { name: 'Born' }).fill('March 4, 1923')
  await bar(page, 'Save').click()
  await expect(page.getByText('“Dottie”')).toBeVisible()
  await expect(bar(page, 'Edit')).toBeVisible()

  const saved = await person(page, 'Dorothy', 'Ashgrove')
  expect(saved).toMatchObject({ nickname: 'Dottie', dob: '1923-03-04' })
  // A save sends the whole person, so her stories must come through it untouched.
  expect(saved!.stories.map((s: { id: string }) => s.id)).toContain('test-story-lunch')
  expect(saved!.stories.length).toBeGreaterThanOrEqual(3)

  await page.reload()
  await openPerson(page, 'Dorothy Ashgrove')
  await expect(page.getByText('“Dottie”')).toBeVisible()
  await expect(page.locator('.pf-timeline')).toContainText('4 Mar 1923')
})

test('cancelling an edit saves nothing', async ({ page }) => {
  await openPerson(page, 'Peter Lindqvist')
  await bar(page, 'Edit').click()
  await page.getByRole('textbox', { name: 'Nickname' }).fill('Nope')
  await bar(page, 'Cancel').click()
  await expect(bar(page, 'Edit')).toBeVisible()
  await expect(page.getByText('“Nope”')).toHaveCount(0)
  expect(await family(page)).toBeUndefined()
})

test('a new person is added to the tree as someone’s child', async ({ page }) => {
  await openTree(page)
  const add = page.getByRole('button', { name: 'Add person' })
  if (!await add.isVisible()) await page.getByRole('button', { name: 'More' }).click()
  await add.click()
  const form = page.locator('form.quick')
  await form.getByRole('button', { name: 'Child', exact: true }).click()
  await form.locator('input[name=first]').fill('Testa')
  await form.locator('input[name=born]').fill('2020')
  await form.getByRole('button', { name: 'Add', exact: true }).click()
  await expect(form).toBeHidden()
  await expect(page.locator('article', { hasText: 'Testa' })).toBeVisible()

  const amara = await person(page, 'Amara', 'Lindqvist'), child = await person(page, 'Testa')
  expect(child).toBeTruthy()
  expect([child!.dadId, child!.momId]).toContain(amara!.id)
  expect(child!.dob).toBe('2020')
  expect((await family(page))!.persons.length).toBe(123)
})
