import { expect, test } from '@playwright/test'

/**
 * The tour page's byline, "museum · By author". On a phone the author wrapped
 * to a second line and left the "·" dangling at the end of the first one
 * (deployed site, "Pinacoteca Nazionale di Bologna ·" / "By Giulia Fontana").
 * Needs the base seed's catalog (`pnpm seed`) and a dev server.
 */
const origin = 'http://localhost:3000'

test('the tour byline never ends a line on its separator, on a phone', async ({
  page,
  request,
}) => {
  const found = await request.get(
    `${origin}/api/tours?where[title][equals]=From gold grounds to Raphael&depth=0&limit=1`,
  )
  const tourId = ((await found.json()) as { docs: { id: string }[] }).docs[0]?.id
  expect(tourId, 'the catalog tour (pnpm seed)').toBeTruthy()

  await page.setViewportSize({ width: 375, height: 812 })
  await page.goto(`${origin}/en/tour/${tourId}`)
  const author = page.getByText('By Giulia Fontana')
  await expect(author).toBeVisible({ timeout: 60_000 })
  // Every separator of the byline shares a line with what follows it.
  const dangling = await author.evaluate((node) => {
    const byline = node.parentElement!
    const items = [...byline.children]
    return items.some((item, index) => {
      if (item.textContent?.trim() !== '·') return false
      const next = items[index + 1]
      return !next || next.getBoundingClientRect().top > item.getBoundingClientRect().bottom - 1
    })
  })
  expect(dangling).toBe(false)
})
