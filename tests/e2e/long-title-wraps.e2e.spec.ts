import { expect, test } from '@playwright/test'

/**
 * Regression: titles have no length cap, and a long word in one (a name, a
 * pasted link) didn't wrap: on a phone the tour or content heading ran off
 * the screen and the browser zoomed the whole page out to fit it.
 */
const origin = 'http://localhost:3000'

test.use({ viewport: { width: 320, height: 720 }, isMobile: true, hasTouch: true })

test('a heading with a long word wraps inside a phone screen', async ({ page, request }) => {
  test.setTimeout(300_000)
  const tours = await request.get(
    `${origin}/api/tours?limit=1&depth=0&where[visibility][equals]=public`,
  )
  const [tour] = ((await tours.json()) as { docs: { id: string }[] }).docs
  await page.goto(`${origin}/en/tour/${tour!.id}`, { timeout: 240_000 })
  const heading = page.getByRole('heading', { level: 1 })
  await heading.evaluate((h1) => {
    h1.textContent = 'Superlongunbrokenwordtitlethatnobodywouldbreakanywhere'.repeat(2)
  })
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320)
  const box = await heading.boundingBox()
  expect(box!.x + box!.width).toBeLessThanOrEqual(320)
})
