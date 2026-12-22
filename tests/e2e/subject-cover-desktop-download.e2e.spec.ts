import { expect, test } from '@playwright/test'

/**
 * Regression: a subject page on a desktop screen downloaded its picture
 * twice, once for the desktop column (460 px) and once, at full screen width
 * and with top priority, for the phone cover it never shows (hidden from
 * `md` but still rendered, `sizes="100vw"`): about 1920 px of image wasted
 * on every desktop visit. Uses the seeded subjects (`pnpm seed:e2e`); the
 * pictures come through our `/api/commons` proxy.
 */
const origin = 'http://localhost:3000'

test.use({ viewport: { width: 1280, height: 900 } })

test('a desktop subject page never fetches the phone cover at screen width', async ({ page }) => {
  test.setTimeout(300_000)
  const res = await page.request.get(`${origin}/api/subjects?limit=50&depth=0`)
  const subjects = ((await res.json()) as { docs: { id: string; image?: string | null }[] }).docs
  const subject = subjects.find((s) => s.image)
  expect(subject, 'a seeded subject with a picture').toBeTruthy()

  const widths: number[] = []
  page.on('request', (request) => {
    const url = new URL(request.url())
    if (
      url.pathname === '/_next/image' &&
      url.searchParams.get('url')?.startsWith('/api/commons')
    ) {
      widths.push(Number(url.searchParams.get('w')))
    }
  })
  await page.goto(`${origin}/en/subject/${subject!.id}`, { timeout: 240_000 })
  await page.waitForLoadState('networkidle')
  expect(widths.length).toBeGreaterThan(0)
  // The desktop column is 460 px wide: at most its 2x candidate.
  expect(Math.max(...widths)).toBeLessThanOrEqual(1080)
})
