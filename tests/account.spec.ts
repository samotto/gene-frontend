import { openAccount, expect, openPerson, tap, test } from './gene'

test('an account access link welcomes the person and walks them through making an account', async ({ page }) => {
  await openAccount(page)
  await page.getByRole('button', { name: 'Text someone' }).click()
  await page.getByRole('searchbox', { name: 'Search by name' }).fill('Peter Lindqvist')
  await page.locator('.sheet .list button', { hasText: 'Peter Lindqvist' }).first().click()
  await page.locator('.as-kinds button', { hasText: 'Account access' }).click()
  await page.locator('.as button[type=submit]').click()
  await expect(page.getByRole('heading', { name: 'Test link ready' })).toBeVisible()
  const link = (await page.locator('.as a.pill').getAttribute('href'))!

  const join = await page.context().newPage()
  await join.goto(link)
  await expect(join.locator('h1')).toHaveText('Welcome to our family space, Peter.')
  await tap(join, 'Make my account')
  await join.getByLabel('First and last name').fill('Peter Lindqvist')
  await join.getByLabel('Email').fill('peter@example.com')
  await tap(join, 'Next')
  await join.getByLabel(/^Password/).fill('lakehouse1945')
  await tap(join, 'Make my account')
  await expect(join.locator('h1')).toHaveText('Check your email.')
  // The link is used up and gone from the address.
  expect(join.url()).not.toContain('account=')

  const again = await page.context().newPage()
  await again.goto(link)
  await expect(again.locator('h1')).toHaveText('This link isn’t open anymore.')
})
