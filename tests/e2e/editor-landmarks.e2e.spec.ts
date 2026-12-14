import { expect, test } from '@playwright/test'

/**
 * The create and edit pages (new content, tour, museum; tour editor) rendered
 * a bare container: no main landmark (the frontend layout leaves it to each
 * page) and only an h2 for the page's title (axe: landmark-one-main,
 * page-has-heading-one, region). Needs the seeded `dev` user and the e2e
 * fixture's tour (`pnpm seed:e2e`).
 */
const origin = 'http://localhost:3000'

test('editor pages have a main landmark headed by an h1', async ({ page }) => {
  test.setTimeout(600_000)
  const login = await page.request.post(`${origin}/api/users/login`, {
    data: { username: 'dev', password: 'test' },
  })
  expect(login.status()).toBe(200)
  const tours = await page.request.get(`${origin}/api/tours?limit=1&depth=0`)
  const tour = ((await tours.json()) as { docs: { id: string; museum: string }[] }).docs[0]
  expect(tour, 'a tour to edit (pnpm seed:e2e)').toBeTruthy()

  const pages: [string, string][] = [
    ['/en/content/new', 'New content'],
    ['/en/museum/new', 'New museum'],
    ['/en/tour/new', 'New tour'],
    [`/en/tour/new?museum=${tour!.museum}`, 'New tour'],
    [`/en/tour/${tour!.id}/edit`, 'Edit tour'],
  ]
  for (const [path, heading] of pages) {
    await page.goto(`${origin}${path}`, { timeout: 240_000 })
    await expect(
      page.getByRole('main').getByRole('heading', { level: 1, name: heading }),
      path,
    ).toBeVisible({ timeout: 120_000 })
  }
})
