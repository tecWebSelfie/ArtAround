import { expect, test } from '@playwright/test'

/**
 * Regression: a segmented control's labels never wrapped, so on a 320px
 * phone a longer language pushed the whole page wider than the screen and
 * it scrolled sideways: the new content's "A work / An artist, style or
 * event" choice in Greek (77px too wide), the visit planner's durations in
 * Maltese (54px).
 */
const origin = 'http://localhost:3000'

test.use({ viewport: { width: 320, height: 700 } })

for (const path of ['/el/content/new', '/mt/tour/plan']) {
  test(`${path} fits a 320px screen`, async ({ page }) => {
    test.setTimeout(300_000)
    // Local e2e fixture account: the new content page needs a signed-in author.
    await page.request.post(`${origin}/api/users/login`, {
      data: { username: 'dev', password: 'test' },
    })
    await page.goto(`${origin}${path}`)
    await expect(page.locator('.mantine-SegmentedControl-root').first()).toBeVisible()
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    )
    expect(overflow).toBeLessThanOrEqual(0)
  })
}
