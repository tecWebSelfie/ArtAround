import { expect, test } from '@playwright/test'

/**
 * Regression: the sign-in form showed Payload's own English message ("The
 * username, email or password is incorrect.") on every language's page.
 * The answer is stubbed with Playwright's `page.route`, so no real account
 * or sign-in budget is touched.
 */
const origin = 'http://localhost:3000'

test('a failed sign-in is explained in the page language', async ({ page }) => {
  test.setTimeout(300_000)
  await page.route('**/api/users/login', (route) =>
    route.fulfill({
      status: 401,
      contentType: 'application/json',
      body: JSON.stringify({
        errors: [{ message: 'The username, email or password is incorrect.' }],
      }),
    }),
  )
  await page.goto(`${origin}/it/login`, { timeout: 240_000 })
  await page.getByLabel('Email o nome utente').fill('qualcuno')
  await page.locator('input[type=password]').fill('sbagliata')
  await page.getByRole('button', { name: 'Accedi' }).last().click()
  await expect(page.getByText('Nome utente, email o password non corretti.')).toBeVisible()
  await expect(page.getByText(/incorrect/)).toHaveCount(0)
})
