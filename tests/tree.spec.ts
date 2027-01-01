import { bar, expect, family, openPerson, openTree, person, test } from './gene'

test('person deletion opens a separate modal and defaults to cancel', async ({ page }) => {
  await openPerson(page, 'Dorothy Ashgrove')
  await bar(page, 'Edit').click()
  const trigger = page.getByRole('button', { name: 'Delete person' })
  await trigger.click()
  const modal = page.locator('dialog[open]')
  await expect(modal).toBeVisible()
  await expect(modal.getByRole('button', { name: 'Cancel' })).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(modal).toHaveCount(0)
  await expect(trigger).toBeVisible()
})

test('a parent’s timeline shows their child’s birth once', async ({ page }) => {
  await openPerson(page, 'Peter Lindqvist')
  const birth = page.locator('.pf-timeline .moment', { hasText: 'Birth of Amara Lindqvist' })
  await expect(birth).toHaveCount(1)
  await expect(birth).toContainText('19 Jul 1975')
  await bar(page, 'Edit').click()
  await expect(birth).toHaveCount(1)
  await expect(birth).not.toHaveRole('button')
})

test('attachments require confirmation before permanent deletion', async ({ page }) => {
  await openPerson(page, 'Dorothy Ashgrove')
  await expect(page.getByRole('heading', { name: /Attachments/ })).toBeVisible()
  await expect(page.locator('.attachment-delete')).toHaveCount(0)
  await bar(page, 'Edit').click()
  await page.locator('.files input[type=file]').setInputFiles({ name: 'record.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4\nexample') })
  const remove = page.getByRole('button', { name: 'Delete attachment record.pdf' })
  await expect(remove).toBeVisible()
  const confirmDelete = async (accept: boolean) => {
    await remove.click()
    const modal = page.getByRole('dialog', { name: 'Delete attachment?' })
    await expect(modal).toContainText('record.pdf')
    await expect(modal.getByRole('button', { name: 'Cancel' })).toBeFocused()
    await modal.getByRole('button', { name: accept ? 'Delete permanently' : 'Cancel' }).click()
  }
  await confirmDelete(false)
  await expect(remove).toBeVisible()
  await page.getByRole('button', { name: 'List', exact: true }).click()
  await confirmDelete(true)
  await expect(remove).toHaveCount(0)
  await openPerson(page, 'Dorothy Ashgrove')
  await expect(page.locator('.file-name', { hasText: 'record.pdf' })).toHaveCount(0)
})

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

test('on a folded-out phone the buttons stay off the name and the page scrolls to its end', async ({ page }, info) => {
  test.skip(info.project.name !== 'computer', 'one screen size of its own')
  await page.setViewportSize({ width: 951, height: 669 })
  await openPerson(page, 'Dorothy Ashgrove')
  const box = async (at: string) => (await page.locator(at).first().boundingBox())!
  const name = await box('.pf-who h2'), edit = await box('.pf-bar button')
  expect(edit.y + edit.height, 'the buttons end above the name').toBeLessThanOrEqual(name.y)
  const gap = await page.locator('.pf-page').evaluate(el => {
    el.scrollTop = el.scrollHeight
    const last = Math.max(...[...el.querySelectorAll('*')].filter(e => (e as HTMLElement).offsetParent).map(e => e.getBoundingClientRect().bottom))
    return el.getBoundingClientRect().bottom - last
  })
  expect(gap, 'room under the last thing on the page').toBeGreaterThanOrEqual(16)
})

test('a big picture used as the profile photo stays one attachment', async ({ page }) => {
  // A PNG of noise, big enough that Gene makes a small "(profile)" copy of it.
  const { deflateSync, crc32 } = await import('node:zlib'), { randomBytes } = await import('node:crypto')
  const chunk = (type: string, data: Buffer) => {
    const body = Buffer.concat([Buffer.from(type), data]), out = Buffer.alloc(body.length + 8)
    out.writeUInt32BE(data.length); body.copy(out, 4); out.writeUInt32BE(crc32(body), body.length + 4)
    return out
  }
  const side = 420, head = Buffer.alloc(13)
  head.writeUInt32BE(side, 0); head.writeUInt32BE(side, 4); head.set([8, 2, 0, 0, 0], 8)
  const rows = Buffer.concat(Array.from({ length: side }, () => Buffer.concat([Buffer.from([0]), randomBytes(side * 3)])))
  const png = Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', deflateSync(rows)), chunk('IEND', Buffer.alloc(0))])
  expect(png.length).toBeGreaterThan(400 * 1024)

  await openPerson(page, 'Peter Lindqvist')
  await bar(page, 'Edit').click()
  await page.locator('.files input[type=file]').setInputFiles({ name: 'Portrait.png', mimeType: 'image/png', buffer: png })
  await page.locator('.file-list .file', { hasText: 'Portrait.png' }).first().click()
  await page.getByRole('button', { name: /Use as profile photo/ }).click()
  await expect(page.locator('.viewer-is')).toContainText('Profile photo')
  await page.keyboard.press('Escape')
  await bar(page, 'Save').click()

  const saved = (await person(page, 'Peter', 'Lindqvist'))!
  expect(saved.photo_id, 'the profile photo is set').toBeTruthy()
  await bar(page, 'Edit').click()
  await expect(page.locator('.files-bar h3 span')).toHaveText('1')
  await expect(page.locator('.file-list li')).toHaveCount(1)
  await expect(page.locator('.file-list li')).toContainText('Portrait.png')
  await expect(page.locator('.file-list .badge')).toHaveText('Profile')
  await expect(page.locator('.file-list li', { hasText: '(profile)' })).toHaveCount(0)
})
