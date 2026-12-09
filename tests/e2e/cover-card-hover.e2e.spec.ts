import { expect, test } from '@playwright/test'

/**
 * A cover card (`CoverCard`, the square cards of the navigator home's rails
 * and of the contents/objects carousels) must stay whole under the mouse.
 * The carousel's viewport clips its row (`overflow: hidden`, Embla needs it),
 * so a card that grew on hover (`hover:scale-[1.02]` on its framed square)
 * lost its outline and rounded corners at the viewport's edges. The hover
 * effect now zooms the picture inside the frame, never the frame itself.
 * Needs `pnpm seed:e2e` (rails to show) and a dev server (the config reuses
 * the running one).
 */
test('a cover card keeps its whole frame inside the carousel on hover', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.goto('http://localhost:3000/en/navigator')
  const frame = page.locator('.mantine-Carousel-slide a .mantine-AspectRatio-root > *').first()
  await expect(frame).toBeVisible({ timeout: 60_000 })

  await frame.hover()
  // Past the hover transition (300ms): the frame's box against the viewport's.
  await page.waitForTimeout(400)
  const clipped = await frame.evaluate((element) => {
    const box = element.getBoundingClientRect()
    const viewport = element.closest('.mantine-Carousel-viewport')!.getBoundingClientRect()
    return {
      top: viewport.top - box.top,
      bottom: box.bottom - viewport.bottom,
      left: viewport.left - box.left,
    }
  })
  // No side past the viewport (the last card may run off the row's right end by design).
  expect(clipped.top).toBeLessThanOrEqual(0)
  expect(clipped.bottom).toBeLessThanOrEqual(0)
  expect(clipped.left).toBeLessThanOrEqual(0)
})
