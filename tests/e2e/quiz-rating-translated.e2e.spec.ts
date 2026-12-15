import { expect, test } from '@playwright/test'
import { requireTourFixture } from '../helpers/tour-fixture'

/**
 * Regression: the quiz result's "How was the tour?" stars came from
 * payload-lfrs's `LfrsRating`, whose texts are fixed English ("Rate 4 out of
 * 5", "Rating saved (4/5)", "Saving…") on every language's page, and whose
 * plain buttons never told a screen reader which score was chosen. The stars
 * are now Mantine's `Rating` (a radio group) named in the page's language.
 * The rating is stubbed with Playwright's `page.route`: nothing is saved.
 * Needs `pnpm seed:e2e` (the fixture's quiz).
 */
const origin = 'http://localhost:3000'

test("the quiz result's rating speaks the page's language", async ({ page }) => {
  const { tourId } = requireTourFixture()
  test.setTimeout(300_000)
  await page.route('**/api/lfrs/review', (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: '{"score":4}' }),
  )
  const login = await page.request.post(`${origin}/api/users/login`, {
    data: { username: 'dev', password: 'test' },
  })
  expect(login.status()).toBe(200)
  await page.goto(`${origin}/it/tour/${tourId}/quiz`, { timeout: 240_000 })
  await page.getByRole('button', { name: 'Inizia il quiz' }).click()
  for (const number of [1, 2]) {
    await expect(page.getByText(`Domanda ${number} di 2`)).toBeVisible({ timeout: 60_000 })
    await page.getByRole('main').getByRole('group').getByRole('button').first().click()
    const next = page.getByRole('button', {
      name: number === 2 ? 'Vedi il risultato' : 'Domanda successiva',
    })
    await expect(next).toBeEnabled({ timeout: 30_000 })
    await next.click()
  }
  await expect(page).toHaveURL(/\/quiz\/result\//, { timeout: 60_000 })

  const four = page.getByRole('radio', { name: 'Vota 4 su 5' })
  await expect(four).toHaveCount(1, { timeout: 60_000 })
  await expect(page.getByRole('button', { name: /^Rate \d out of 5$/ })).toHaveCount(0)
  // Mantine's "no score yet" radio is not a score of zero.
  await expect(page.getByRole('radio', { name: 'Nessun voto' })).toHaveCount(1)
  // The radios are visually hidden: a visitor taps the star, their label.
  const id = await four.getAttribute('id')
  await page.locator(`label[for="${id}"]`).click()
  await expect(four).toBeChecked()
  await expect(page.getByText('Valutazione salvata')).toBeVisible()
})
