import { expect, test } from '@playwright/test'

/**
 * Regression: in the tour editor each stop's arrows were all named "Move up"
 * and "Move down", so a screen reader's button list read a column of
 * identical controls, without the stop they move (its drag handle and Remove
 * already named it). Needs the seeded `dev` user and the e2e fixture
 * (`pnpm seed:e2e`): the first tour has two stops.
 */
const origin = 'http://localhost:3000'

test('the stop arrows name the stop they move', async ({ page }) => {
  test.setTimeout(600_000)
  const login = await page.request.post(`${origin}/api/users/login`, {
    data: { username: 'dev', password: 'test' },
  })
  expect(login.status()).toBe(200)
  const tours = await page.request.get(`${origin}/api/tours?limit=1&depth=0`)
  const tour = ((await tours.json()) as { docs: { id: string }[] }).docs[0]
  expect(tour, 'a tour to edit (pnpm seed:e2e)').toBeTruthy()

  await page.goto(`${origin}/en/tour/${tour!.id}/edit`, { timeout: 240_000 })
  const remove = page.getByRole('button', { name: /^Remove (?!them)/ })
  await expect(remove.first()).toBeVisible({ timeout: 120_000 })
  const titles = (await remove.evaluateAll((buttons) =>
    buttons.map((button) => button.getAttribute('aria-label')!.replace(/^Remove /, '')),
  )) as string[]
  expect(titles.length).toBeGreaterThan(1)
  for (const title of titles) {
    await expect(page.getByRole('button', { name: `Move ${title} up`, exact: true })).toHaveCount(1)
    await expect(page.getByRole('button', { name: `Move ${title} down`, exact: true })).toHaveCount(
      1,
    )
  }
})
