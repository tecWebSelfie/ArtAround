import { expect, test } from '@playwright/test'
import { requireTourFixture } from '../helpers/tour-fixture'

const origin = 'http://localhost:3000'

/**
 * Regression: Next.js keeps the scroll position on a link navigation while the
 * new page is visible, and a detail page always is (it starts under the
 * header). From a scrolled list the next page opened scrolled too: the tour
 * page from a navigator scrolled by 180px hid its Back link and first stop.
 * `ScrollToTopOnArrival` (detail layouts) starts the page at its top on a
 * link, and leaves Back to restore the list where it was.
 */
test('a detail page opened from a scrolled page starts at its top; Back restores the list', async ({
  page,
}) => {
  const { tourId } = requireTourFixture()
  test.setTimeout(180_000)
  await page.setViewportSize({ width: 1024, height: 600 })
  await page.goto(`${origin}/en/tour/${tourId}`, { timeout: 120_000 })
  const stops = page.locator(`a[href^="/en/content/"]`)
  await expect(stops.first()).toBeVisible({ timeout: 60_000 })
  const lastStop = stops.last()
  // Scrolled less than the header's height: Next.js scrolls a new page into
  // view only when its top is off screen, so a small scroll is the one it
  // kept (a long one passed even without the fix). The window ends just above
  // the last stop's end, whatever the page's layout: the page always scrolls,
  // and the stop is then whole in view, so clicking it scrolls nothing more.
  const stopEnd = await lastStop.evaluate(
    (stop) => stop.getBoundingClientRect().bottom + window.scrollY,
  )
  await page.setViewportSize({ width: 1024, height: Math.ceil(stopEnd) - 20 })
  await page.evaluate(() => window.scrollTo(0, 40))
  const listScroll = await page.evaluate(() => window.scrollY)
  expect(listScroll).toBeGreaterThan(0)

  await lastStop.click()
  await expect(page).toHaveURL(/\/en\/content\//, { timeout: 60_000 })
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible({ timeout: 60_000 })
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0)

  await page.goBack()
  await expect(page).toHaveURL(`${origin}/en/tour/${tourId}`)
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(0)
})
