import { expect, test } from '@playwright/test'

/**
 * Regression: the password fields' show/hide button kept Mantine's English
 * name ("Toggle password visibility") on every language's sign-in and
 * sign-up page.
 */
const origin = 'http://localhost:3000'

test('the password show/hide button speaks the page language', async ({ page }) => {
  test.setTimeout(300_000)
  for (const auth of ['login', 'signup']) {
    await page.goto(`${origin}/it/${auth}`, { timeout: 240_000 })
    await expect(page.getByRole('button', { name: 'Toggle password visibility' })).toHaveCount(0)
    await expect(
      page.getByRole('button', { name: 'Mostra o nascondi la password' }).first(),
    ).toBeAttached()
  }
})
