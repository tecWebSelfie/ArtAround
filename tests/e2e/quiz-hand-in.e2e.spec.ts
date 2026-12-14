import { expect, test } from '@playwright/test'
import { requireTourFixture } from '../helpers/tour-fixture'

/**
 * Handing the quiz in: once the attempt was saved, the quiz cleared its saved
 * answers before the result page arrived, so the cursor clamped back to the
 * first question and the visitor saw "Question 1 of 2" again (with nothing
 * answered) until the result loaded. The result page is slowed down here so
 * that gap is long enough to see. Needs `pnpm seed:e2e` (the fixture's quiz).
 */
const origin = 'http://localhost:3000'

test('handing the quiz in never shows the first question again', async ({ page }) => {
  const { tourId } = requireTourFixture()
  test.setTimeout(300_000)
  // Hold the result page's request so the hand-in's in-between state lasts.
  await page.route(/\/quiz\/result\//, async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 4_000))
    await route.continue()
  })
  // Signed in, as when it was seen: the attempt is then saved to the account.
  const login = await page.request.post(`${origin}/api/users/login`, {
    data: { username: 'dev', password: 'test' },
  })
  expect(login.status()).toBe(200)
  await page.goto(`${origin}/en/tour/${tourId}/quiz`, { timeout: 240_000 })
  await page.getByRole('button', { name: 'Start the quiz' }).click()

  for (const number of [1, 2]) {
    await expect(page.getByText(`Question ${number} of 2`)).toBeVisible({ timeout: 60_000 })
    // Any answer: the first option of the question's answer group.
    await page.getByRole('main').getByRole('group').getByRole('button').first().click()
    const next = page.getByRole('button', {
      name: number === 2 ? 'See your results' : 'Next question',
    })
    await expect(next).toBeEnabled({ timeout: 30_000 })
    await next.click()
  }

  // Until the result shows, the last question stays (or a wait), never the first.
  // Sampled, not an auto-retrying assertion: the first question only flashed.
  const firstQuestion = page.getByText('Question 1 of 2')
  const deadline = Date.now() + 30_000
  while (!/\/quiz\/result\//.test(page.url()) && Date.now() < deadline) {
    expect(await firstQuestion.isVisible(), 'the first question came back').toBe(false)
    await page.waitForTimeout(100)
  }
  await expect(page).toHaveURL(/\/quiz\/result\//, { timeout: 60_000 })
  // The result names its tab after the tour (it read just "Artaround").
  await expect(page).toHaveTitle(/^Quiz results · .+ · Artaround$/, { timeout: 60_000 })
})
