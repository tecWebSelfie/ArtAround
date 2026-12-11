import { expect, test } from '@playwright/test'

/**
 * Every page names itself in the browser tab (WCAG 2.4.2). The deployed site's
 * marketplace, QR scanner, checkout outcome and museum/tour navigation all read
 * just "Artaround", so tabs, history and screen readers could not tell them
 * apart. Needs the base seed's catalog (`pnpm seed`) and a dev server.
 */
const origin = 'http://localhost:3000'
const TOUR = 'From gold grounds to Raphael'

test('pages without their own heading still name their tab', async ({ page, request }) => {
  // The navigation pages compile slowly on a cold `next dev`.
  test.setTimeout(300_000)
  const found = await request.get(
    `${origin}/api/tours?where[title][equals]=${TOUR}&depth=0&limit=1`,
  )
  const tour = ((await found.json()) as { docs: { id: string; museum: string }[] }).docs[0]
  expect(tour, 'the catalog tour (pnpm seed)').toBeTruthy()
  const museum = (await (
    await request.get(`${origin}/api/museums/${tour!.museum}?depth=0`)
  ).json()) as { name: string }

  const expectations: [string, RegExp][] = [
    ['/en/marketplace', /^Marketplace · Artaround$/],
    ['/it/marketplace', /^Marketplace · Artaround$/],
    ['/en/scan', /^Scan a QR code · Artaround$/],
    ['/en/checkout/cancel', /^Checkout cancelled · Artaround$/],
    ['/en/room/ZZZZZZ', /^This group has ended · Artaround$/],
    [`/en/museum/${tour!.museum}/navigation`, new RegExp(`^${museum.name} · Artaround$`)],
    [`/en/museum/${tour!.museum}/navigation/tour/${tour!.id}`, new RegExp(`^${TOUR} · Artaround$`)],
  ]
  for (const [path, title] of expectations) {
    await page.goto(`${origin}${path}`, { waitUntil: 'commit', timeout: 120_000 })
    await expect(page, path).toHaveTitle(title, { timeout: 60_000 })
  }
})
