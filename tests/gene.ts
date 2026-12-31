// Shared by every test: a page that can only reach the site served from this machine.
import { test as base, expect, type Page } from '@playwright/test'

export { expect }
export const TREE = '/joshtest/'
export const SIMPLE = '/hello/?test'

export const test = base.extend<{ safe: void }>({
  safe: [async ({ context, baseURL }, use) => {
    const outside: string[] = [], errors: string[] = []
    // The made-up family answers everything inside the browser. A request to anywhere else is a bug, and it could
    // be a request to the real Gene API, so it is stopped here and fails the test.
    await context.route(url => url.origin !== new URL(baseURL!).origin && !/^(data|blob|about):/.test(url.href), route => {
      outside.push(route.request().method() + ' ' + route.request().url())
      return route.abort()
    })
    context.on('page', page => page.on('pageerror', err => errors.push(err.message)))
    await use()
    expect(outside, 'requests that left the test site').toEqual([])
    expect(errors, 'errors on the page').toEqual([])
  }, { auto: true }],
})

/** The made-up family as the browser has it stored. */
export const family = (page: Page) => page.evaluate(() => {
  const key = Object.keys(localStorage).find(k => k.endsWith(':test-family:v3'))
  return key ? JSON.parse(localStorage.getItem(key)!) as { persons: Record<string, any>[], events: Record<string, any>[] } : undefined
})
export const person = async (page: Page, first: string, last?: string) =>
  (await family(page))?.persons.find(p => p.first_name === first && (last === undefined || p.last_name === last))

/** Opens the tree and waits for it to draw. */
export async function openTree(page: Page) {
  // A tab in the background draws slowly, and a test may just have been busy in another one.
  await page.bringToFront()
  await page.goto(TREE)
  await expect(page.getByRole('button', { name: /^In focus/ })).toBeVisible()
}
/** Opens someone's page by searching for them, which works at every screen size and wherever they sit in the tree. */
export async function openPerson(page: Page, name: string) {
  await openTree(page)
  await page.getByRole('button', { name: 'Search people' }).click()
  await page.getByRole('searchbox', { name: 'Search by name' }).fill(name)
  await page.keyboard.press('Enter')
  const card = page.locator('article.focus', { hasText: name })
  await card.locator('.cover').click()
  await expect(page.locator('.pf-who h2')).toHaveText(name)
}
/** A button in the bar across the top of a person's page. Icons are part of a button's name, so these go by their words. */
export const bar = (page: Page, words: string) => page.locator('.pf-bar button', { hasText: new RegExp('^\\s*' + words + '\\s*$') })

/** A button on the simple page or the answer page, by the words on it. */
export const tap = (page: Page, words: string | RegExp) => page.locator('button:visible', { hasText: words }).first().click()

export async function openAccount(page: Page) {
  await openTree(page)
  const more = page.getByRole('button', { name: 'More' })
  if (await more.isVisible()) await more.click()
  await page.getByRole('button', { name: /^Account:/ }).click()
}

/** Makes an invite for someone from their page in the tree and returns its link. Nothing is sent anywhere. */
export async function invite(page: Page, name: string) {
  await openAccount(page)
  await page.getByRole('button', { name: 'Text someone' }).click()
  await page.getByRole('searchbox', { name: 'Search by name' }).fill(name)
  await page.locator('.sheet .list button', { hasText: name }).first().click()
  // An Owner chooses between the two kinds of invite first.
  await page.locator('.as-kinds button', { hasText: 'Simplified access' }).click()
  await page.locator('.as button[type=submit]').click()
  await expect(page.getByRole('heading', { name: 'Test link ready' })).toBeVisible()
  return (await page.locator('.as a.pill').getAttribute('href'))!
}
/** Invites someone, opens their link in a second tab and joins as them. Returns the simple page, on its first screen. */
export async function join(page: Page, name: string) {
  const link = await invite(page, name), first = name.split(' ')[0]
  const simple = await page.context().newPage()
  await simple.goto(link)
  await expect(simple.locator('h1')).toHaveText(`Hi, ${first}. Your family added you to Gene.`)
  await tap(simple, `Yes, I’m ${first}`)
  await expect(simple.locator('.home')).toBeVisible()
  return simple
}
