import { expect, test } from '@playwright/test'
import { requireTourFixture } from '../helpers/tour-fixture'

/**
 * Regression: on a phone held sideways the header and the two-row dock took
 * all but ~60 of the screen's 340px, so the map could not be read. Height is
 * the scarce side there: the dock is one row (`phone-landscape`, globals.css)
 * and the map keeps at least 40% of the screen.
 * Needs `pnpm seed:e2e` and a dev server (the config reuses the running one).
 */
test('a phone held sideways keeps a readable strip of the map', async ({ page }) => {
  test.setTimeout(90_000)
  const fixture = requireTourFixture()
  await page.setViewportSize({ width: 740, height: 340 })
  // At the first work already, so the dock shows the walk and not the question.
  await page.goto(`${fixture.url}?at=${fixture.objectIds[0]}`, { waitUntil: 'domcontentloaded' })
  const lead = page.getByRole('button', { name: /^Open stop/ })
  await expect(lead).toBeVisible({ timeout: 60_000 })
  await expect
    .poll(async () => {
      const header = await page.locator('.mantine-AppShell-header').last().boundingBox()
      const footer = await page.locator('.mantine-AppShell-footer').last().boundingBox()
      return footer!.y - (header!.y + header!.height)
    })
    .toBeGreaterThan(340 * 0.4)
  // One row: the way forward beside the search, both fully on screen.
  const search = page.getByRole('button', { name: 'Search', exact: true }).last()
  const [a, b] = [await lead.boundingBox(), await search.boundingBox()]
  expect(Math.abs(a!.y + a!.height / 2 - (b!.y + b!.height / 2))).toBeLessThan(8)
  await expect(search).toBeInViewport({ ratio: 1 })
})
