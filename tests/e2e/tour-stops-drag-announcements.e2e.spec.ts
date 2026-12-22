import { expect, test } from '@playwright/test'

/**
 * Regression: the tour editor's drag handles used dnd-kit's built-in screen
 * reader texts, in English whatever the page's language ("To pick up a
 * draggable item, press the space bar…", role "draggable"), and its
 * announcements named a stop by its id: "Picked up draggable item
 * 6b2062bb842a026d789a1f8b." The handle now says, in the page's language,
 * how to move the stop, and the announcements name the stop by its title.
 * Needs the seeded `dev` user and the e2e fixture (`pnpm seed:e2e`): the
 * first tour has two stops. Nothing is saved: the drag is cancelled.
 */
const origin = 'http://localhost:3000'

test('the drag handles speak the page language and name the stop', async ({ page }) => {
  test.setTimeout(600_000)
  const login = await page.request.post(`${origin}/api/users/login`, {
    data: { username: 'dev', password: 'test' },
  })
  expect(login.status()).toBe(200)
  const tours = await page.request.get(`${origin}/api/tours?limit=1&depth=0`)
  const tour = ((await tours.json()) as { docs: { id: string }[] }).docs[0]
  expect(tour, 'a tour to edit (pnpm seed:e2e)').toBeTruthy()

  await page.goto(`${origin}/it/tour/${tour!.id}/edit`, { timeout: 240_000 })
  const handle = page.getByRole('button', { name: /^Trascina per riordinare / }).first()
  await expect(handle).toBeVisible({ timeout: 120_000 })
  const title = (await handle.getAttribute('aria-label'))!.replace(/^Trascina per riordinare /, '')

  // dnd-kit sets the handle's attributes once it has hydrated.
  await expect(handle).toHaveAttribute('aria-describedby', /.+/)
  await expect(handle).not.toHaveAttribute('aria-roledescription', 'draggable')
  const description = await handle.evaluate(
    (el) => document.getElementById(el.getAttribute('aria-describedby') ?? '')?.textContent ?? '',
  )
  expect(description).toContain('barra spaziatrice')

  await handle.focus()
  await page.keyboard.press('Space')
  const announcement = page.locator('[id^="dnd-kit-announcement"]')
  await expect(announcement).toContainText(title)
  await expect(announcement).not.toContainText(/[0-9a-f]{24}/)
  await page.keyboard.press('Escape')
  await expect(announcement).toContainText(title)
  await expect(announcement).not.toContainText(/[0-9a-f]{24}/)
})
