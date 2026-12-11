import { expect, test } from '@playwright/test'

// Regression: the meta description was English on every language's pages
// (`<html lang="it">` with an English description), so search engines showed
// it untranslated.
test('the meta description is in the page language', async ({ page }) => {
  test.setTimeout(300_000)
  await page.goto('http://localhost:3000/it/navigator', { timeout: 240_000, waitUntil: 'commit' })
  await expect(page.locator('meta[name="description"]')).toHaveAttribute(
    'content',
    'Navigazione museale per tutti, ovunque.',
    { timeout: 120_000 },
  )
})
