import { expect, test } from '@playwright/test'

/**
 * Regression: the site's 404 page sent the English tab title "Page not
 * found" on every language, and once hydrated the tab fell back to the bare
 * "Artaround". It now keeps the title in the page's language.
 */
const origin = 'http://localhost:3000'

for (const path of ['/it/a-page-that-does-not-exist', '/it/tour/zzz']) {
  test(`the 404 tab is named in the page's language: ${path}`, async ({ page }) => {
    test.setTimeout(300_000)
    const response = await page.goto(`${origin}${path}`, { timeout: 240_000 })
    expect(response?.status()).toBe(404)
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Pagina non trovata')
    // Past hydration, when the title used to fall back.
    await page.waitForLoadState('networkidle')
    await expect(page).toHaveTitle('Pagina non trovata · Artaround')
  })
}
