import { expect, test } from '@playwright/test'

/**
 * Regression: switching the language rebuilt the URL from its path alone, so
 * the query was lost: a search's text and page, a map's position and
 * destination (`?at=`, `?to=`), a checkout's return. Now only the `[lng]`
 * segment changes.
 */
const origin = 'http://localhost:3000'

test('switching the language keeps the query string', async ({ page }) => {
  test.setTimeout(300_000)
  await page.goto(`${origin}/it/search/tours?q=tour&page=1`, { timeout: 240_000 })
  await page
    .getByRole('button', { name: /^Lingua: / })
    .first()
    .click()
  await page.getByRole('option', { name: /English/ }).click()
  await expect(page).toHaveURL(`${origin}/en/search/tours?q=tour&page=1`, { timeout: 60_000 })
  await expect(page.getByRole('searchbox').or(page.getByRole('textbox')).first()).toBeVisible()
})

// Regression: the header's sign-in link sent `?next=` with the path only,
// so after signing in a visitor came back to an empty search.
test('signing in from a search comes back to that search', async ({ page }) => {
  test.setTimeout(300_000)
  await page.goto(`${origin}/en/search/tours?q=tour`, { timeout: 240_000 })
  await page.getByRole('link', { name: 'Sign in' }).first().click()
  await expect(page).toHaveURL(
    `${origin}/en/login?next=${encodeURIComponent('/en/search/tours?q=tour')}`,
    { timeout: 60_000 },
  )
})
