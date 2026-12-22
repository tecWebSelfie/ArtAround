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

// Regression: a taken username or email showed Payload's "The following
// field is invalid: username" in English, without saying it was taken.
test('a taken username or email is flagged on its field in the page language', async ({ page }) => {
  test.setTimeout(300_000)
  let taken = 'username'
  await page.route('**/api/users', (route) =>
    route.request().method() === 'POST'
      ? route.fulfill({
          status: 400,
          contentType: 'application/json',
          body: JSON.stringify({
            errors: [
              {
                name: 'ValidationError',
                data: { collection: 'users', errors: [{ message: 'taken', path: taken }] },
                message: `The following field is invalid: ${taken}`,
              },
            ],
          }),
        })
      : route.continue(),
  )
  await page.goto(`${origin}/it/signup`, { timeout: 240_000 })
  await page.getByLabel('Nome', { exact: false }).first().fill('Ada')
  await page.getByLabel('Cognome').fill('Lovelace')
  await page.getByLabel('Nome utente').fill('ada')
  await page.getByLabel('Email').fill('ada@example.test')
  const passwords = page.locator('input[type=password]')
  await passwords.nth(0).fill('a-long-test-pass')
  await passwords.nth(1).fill('a-long-test-pass')
  const submit = page.getByRole('button', { name: /Crea/ }).last()
  await submit.click()
  await expect(page.getByText('Questo nome utente è già in uso.')).toBeVisible()
  await expect(page.getByText(/field is invalid/)).toHaveCount(0)

  taken = 'email'
  await submit.click()
  await expect(page.getByText('Esiste già un account con questa email.')).toBeVisible()
})
