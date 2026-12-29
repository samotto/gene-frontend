import { expect, test } from './gene'
import type { Page } from '@playwright/test'

// These are the pages a real family uses, so they would call the Gene API. Here a pretend server on this machine
// answers "not signed in" to everything, which is what a visitor with no account and no link gets.
async function signedOut(page: Page, baseURL: string) {
  const asked: string[] = []
  await page.route('http://127.0.0.1:8000/**', route => {
    const request = route.request()
    asked.push(request.method() + ' ' + new URL(request.url()).pathname)
    return route.fulfill({
      status: request.method() === 'OPTIONS' ? 200 : request.url().includes('/links/') ? 404 : 401,
      headers: { 'access-control-allow-origin': new URL(baseURL).origin, 'access-control-allow-credentials': 'true', 'access-control-allow-headers': 'content-type,authorization' },
      json: { detail: 'Not authenticated' },
    })
  })
  return asked
}

test('the homepage asks a visitor to sign in and shows no family', async ({ page, baseURL }) => {
  const asked = await signedOut(page, baseURL!)
  await page.goto('/')
  await expect(page.getByText('Sign in to Gene')).toBeVisible()
  await expect(page.locator('input[type=email]')).toBeVisible()
  await expect(page.locator('input[type=password]')).toBeVisible()
  await expect(page.locator('article')).toHaveCount(0)
  expect(asked).toEqual(['GET /users/me'])
})

test('the simple page with no link asks for one', async ({ page, baseURL }) => {
  await signedOut(page, baseURL!)
  await page.goto('/hello/')
  await expect(page.locator('h1')).toHaveText('Ask your family to text you a link.')
  await expect(page.locator('button', { hasText: 'I already have an account' })).toBeVisible()
})

test('a question link the server does not know is turned away', async ({ page, baseURL }) => {
  const asked = await signedOut(page, baseURL!)
  await page.goto('/answer/#' + 'ab'.repeat(32))
  await expect(page.locator('h1')).toHaveText('This question isn’t open any more.')
  expect(asked.filter(a => !a.startsWith('OPTIONS'))).toEqual(['POST /links/open'])
})
