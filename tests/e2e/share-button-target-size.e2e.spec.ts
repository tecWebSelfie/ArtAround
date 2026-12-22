import { expect, test } from '@playwright/test'

/**
 * Regression: on content and object pages the Share button (the compact
 * `xs` variant, beside the section's Edit/Delete buttons) was an 18×18 px
 * icon: below the 24 px minimum touch target (WCAG 2.5.8) and smaller than
 * the 30 px buttons next to it. Uses the e2e fixture (`pnpm seed:e2e`).
 */
const origin = 'http://localhost:3000'

test.use({ viewport: { width: 375, height: 812 }, hasTouch: true })

for (const collection of ['contents', 'objects'] as const) {
  test(`the ${collection} page's Share button is a full touch target`, async ({ page }) => {
    test.setTimeout(300_000)
    const list = await page.request.get(`${origin}/api/${collection}?limit=1&depth=0`)
    const [doc] = ((await list.json()) as { docs: { id: string }[] }).docs
    const path = collection === 'contents' ? 'content' : 'object'
    await page.goto(`${origin}/en/${path}/${doc!.id}`, { timeout: 240_000 })
    const share = page.getByRole('button', { name: 'Share', exact: true }).first()
    await expect(share).toBeVisible({ timeout: 120_000 })
    const box = (await share.boundingBox())!
    expect(box.width).toBeGreaterThanOrEqual(24)
    expect(box.height).toBeGreaterThanOrEqual(24)
  })
}
