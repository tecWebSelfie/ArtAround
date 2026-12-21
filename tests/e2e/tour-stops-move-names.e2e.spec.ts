import { expect, test } from '@playwright/test'
import { requireTourFixture } from '../helpers/tour-fixture'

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

// The two focus specs edit the fixture's tour, which has exactly two stops:
// the first tour the API returns can be one another spec created, with more
// stops (in CI its first stop was "Second stop"), where a move does not
// reach the end and a second removal leaves a stop.

// Regression: moving a stop with its arrow dropped the keyboard focus to the
// page: at the route's end the pressed arrow becomes disabled, which blurs
// it. Focus now stays on the moved stop, on the arrow that can still act.
// Nothing is saved: the form is left without submitting.
test('moving a stop keeps the focus on it', async ({ page }) => {
  test.setTimeout(600_000)
  const login = await page.request.post(`${origin}/api/users/login`, {
    data: { username: 'dev', password: 'test' },
  })
  expect(login.status()).toBe(200)
  await page.goto(`${origin}/en/tour/${requireTourFixture().tourId}/edit`, { timeout: 240_000 })
  const remove = page.getByRole('button', { name: /^Remove (?!them)/ })
  await expect(remove.first()).toBeVisible({ timeout: 120_000 })
  const title = (await remove.first().getAttribute('aria-label'))!.replace(/^Remove /, '')

  await page.getByRole('button', { name: `Move ${title} down`, exact: true }).focus()
  await page.keyboard.press('Enter')
  // Now last: its "down" arrow is disabled, so the focus moves to "up".
  await expect(page.getByRole('button', { name: `Move ${title} up`, exact: true })).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('button', { name: `Move ${title} down`, exact: true })).toBeFocused()
})

// Regression: removing a stop unmounted the focused Remove button, so the
// focus fell back to the page. It now lands on the stop that took its place
// (here the next one). Nothing is saved.
test('removing a stop keeps the focus in the stops', async ({ page }) => {
  test.setTimeout(600_000)
  const login = await page.request.post(`${origin}/api/users/login`, {
    data: { username: 'dev', password: 'test' },
  })
  expect(login.status()).toBe(200)
  await page.goto(`${origin}/en/tour/${requireTourFixture().tourId}/edit`, { timeout: 240_000 })
  const remove = page.getByRole('button', { name: /^Remove (?!them)/ })
  await expect(remove.nth(1)).toBeVisible({ timeout: 120_000 })
  const second = (await remove.nth(1).getAttribute('aria-label'))!

  await remove.first().focus()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('button', { name: second, exact: true })).toBeFocused()
  // The last stop gone, focus goes to the picker that adds one.
  await page.keyboard.press('Enter')
  await expect(page.getByRole('combobox', { name: 'Add a stop' })).toBeFocused()
})
