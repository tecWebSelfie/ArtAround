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
