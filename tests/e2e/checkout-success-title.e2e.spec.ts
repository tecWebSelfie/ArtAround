import { expect, test } from '@playwright/test'

/**
 * Regression: the Stripe return page's tab always read "Payment received",
 * also while its heading said the payment was not confirmed yet (or asked
 * to sign in first). The tab now names the page, whatever its state.
 * Signed in as the seeded `dev` user; the session id is made up, so the
 * payment stays unconfirmed and nothing is recorded.
 */
const origin = 'http://localhost:3000'

test('the checkout return tab never claims an unconfirmed payment', async ({ page }) => {
  test.setTimeout(300_000)
  await page.goto(`${origin}/en/checkout/success?session_id=cs_test_unknown`, {
    timeout: 240_000,
  })
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Sign in to see your purchase')
  await expect(page).toHaveTitle('Your purchase · Artaround')

  const login = await page.request.post(`${origin}/api/users/login`, {
    data: { username: 'dev', password: 'test' },
  })
  expect(login.status()).toBe(200)
  await page.reload()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Payment not confirmed yet')
  await expect(page).toHaveTitle('Your purchase · Artaround')
})
