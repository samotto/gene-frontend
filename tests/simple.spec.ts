import { openAccount, expect, join, openPerson, person, SIMPLE, tap, test } from './gene'

test('an invite link opens the simple page as that person, and the device stays joined', async ({ page }) => {
  const simple = await join(page, 'Peter Lindqvist')
  for (const tile of ['Tell a story', 'Add a picture', 'Add a person', 'Birthdays', 'Family tree', 'Read a story'])
    await expect(simple.locator('.home button', { hasText: tile })).toBeVisible()
  // The link is gone from the address, so it can't be read off the screen or shared by mistake.
  expect(simple.url()).not.toContain('join=')

  // Coming back later needs no link and no sign-in.
  await simple.goto(SIMPLE)
  await expect(simple.locator('.home')).toBeVisible()
})

test('a used invite link does not let a second person in', async ({ page, browser, baseURL }) => {
  await join(page, 'Peter Lindqvist')
  const stored = await page.evaluate(() => Object.fromEntries(Object.entries(localStorage).filter(([k]) => k.includes(':test-family:v3'))))
  const token = (JSON.parse(stored[Object.keys(stored).find(k => k.endsWith(':links'))!]) as { token: string }[])[0].token

  // Another phone that somehow has the same made-up family but never joined.
  const other = await browser.newContext({ baseURL })
  await other.route(url => url.origin !== new URL(baseURL!).origin, route => route.abort())
  const stranger = await other.newPage()
  await stranger.goto(SIMPLE)
  await stranger.evaluate(items => { for (const [k, v] of Object.entries(items)) localStorage.setItem(k, v) }, stored)
  await stranger.goto(SIMPLE + '#join=' + token)
  await stranger.reload()
  await expect(stranger.locator('h1')).toHaveText('This link isn’t working.')
  await expect(stranger.locator('.home')).toHaveCount(0)
  await other.close()
})

test('turning an invite off shuts that device out', async ({ page }) => {
  const simple = await join(page, 'Peter Lindqvist')
  await page.reload()
  await openAccount(page)
  await page.getByRole('button', { name: 'Text someone' }).click()
  await page.getByRole('searchbox', { name: 'Search by name' }).fill('Peter Lindqvist')
  await page.locator('.sheet .list button', { hasText: 'Peter Lindqvist' }).first().click()
  await expect(page.locator('.as-invites li')).toContainText('in use')
  await page.locator('.as-invites button', { hasText: 'Turn off' }).click()
  await page.locator('.as-invites button', { hasText: 'Yes, turn it off' }).click()
  await expect(page.locator('.as-invites li')).toHaveCount(0)

  await simple.goto(SIMPLE)
  await expect(simple.locator('h1')).toBeVisible()
  await expect(simple.locator('.home')).toHaveCount(0)
})

test('a story told on the simple page shows up on that person in the tree', async ({ page }) => {
  const simple = await join(page, 'Peter Lindqvist')
  await tap(simple, 'Tell a story')
  await tap(simple, 'Grace')
  await tap(simple, 'Next')
  await tap(simple, 'I’d rather type')
  await simple.locator('#text').fill('We met at the lake in 1970.')
  await tap(simple, 'Next')
  await expect(simple.locator('h1')).toHaveText('Here is your story. Is it right?')
  await tap(simple, 'Keep it')
  await tap(simple, 'No, that’s all')
  await expect(simple.locator('h1')).toHaveText('Thank you, Peter. Your story is saved.')

  const grace = await person(simple, 'Grace', 'Okonkwo')
  expect(grace!.stories).toContainEqual(expect.objectContaining({ text: 'We met at the lake in 1970.', by: 'Peter Lindqvist' }))

  await page.reload()
  await openPerson(page, 'Grace Okonkwo')
  await page.locator('.profile-stories').click()
  await expect(page.locator('.st-cover', { hasText: 'Told by Peter Lindqvist' })).toBeVisible()
})

test('words typed on the simple page survive closing it before they are sent', async ({ page }) => {
  const simple = await join(page, 'Peter Lindqvist')
  await tap(simple, 'Tell a story')
  await tap(simple, 'Grace')
  await tap(simple, 'Next')
  await tap(simple, 'I’d rather type')
  await simple.locator('#text').fill('Half a story.')
  await simple.goto(SIMPLE)
  await tap(simple, 'Tell a story')
  await expect(simple.locator('h1')).toContainText('Carry on with your story')
  await tap(simple, 'Yes, carry')
  await expect(simple.locator('body')).toContainText('Half a story.')
})

test('a person added on the simple page joins the tree, and can be taken back', async ({ page }) => {
  const simple = await join(page, 'Peter Lindqvist')
  await tap(simple, 'Add a person')
  await simple.locator('#first').fill('Hazel')
  await tap(simple, 'Next')
  await tap(simple, 'Kofi')
  await tap(simple, 'Next')
  await tap(simple, 'Daughter')
  await tap(simple, 'Next')
  await simple.locator('#born').fill('2015')
  await tap(simple, 'Next')
  await expect(simple.locator('h1')).toContainText('Is this right')
  await tap(simple, 'Yes')
  await expect(simple.locator('h1')).toContainText('Hazel is in the family')

  const kofi = await person(simple, 'Kofi', 'Lindqvist')
  let hazel = await person(simple, 'Hazel')
  expect(hazel).toMatchObject({ dob: '2015', dadId: kofi!.id })
  expect(hazel!.added.by).toBe('Peter Lindqvist')

  await tap(simple, 'change something')
  await expect(simple.locator('h1')).toContainText('Is this right')
  expect(await person(simple, 'Hazel')).toBeUndefined()
})
