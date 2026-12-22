import { expect, test } from '@playwright/test'

// Regression: on phones the tab pages' top row (wordmark, language and museum
// switches) was a bare div outside every landmark, so screen-reader landmark
// navigation never reached it (axe: region).
test.use({ viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true })

test('the phone top row of the tab pages is the banner', async ({ page }) => {
  test.setTimeout(300_000)
  await page.goto('http://localhost:3000/en/marketplace', { timeout: 240_000 })
  await expect(page.getByRole('banner').getByRole('link', { name: 'Artaround' })).toBeVisible({
    timeout: 120_000,
  })
})
