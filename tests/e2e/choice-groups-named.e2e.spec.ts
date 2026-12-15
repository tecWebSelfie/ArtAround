import { expect, test } from '@playwright/test'

/**
 * Regression: the content and tour forms' choices (what a content is about,
 * its visibility) sat in a Mantine Input.Wrapper whose <label for> pointed
 * at no element, so the radio groups had no accessible name; the read-only
 * rights holder had the same orphan label.
 */
const origin = 'http://localhost:3000'

test('the editors name their choice groups and leave no orphan label', async ({ page }) => {
  test.setTimeout(300_000)
  // Local e2e fixture account.
  await page.request.post(`${origin}/api/users/login`, {
    data: { username: 'dev', password: 'test' },
  })
  await page.goto(`${origin}/en/content/new`, { timeout: 240_000 })
  await expect(page.getByRole('radiogroup', { name: 'What is it about?' })).toBeVisible()
  await expect(page.getByRole('radiogroup', { name: 'Visibility' })).toBeVisible()
  const orphans = () =>
    page.evaluate(
      () =>
        [...document.querySelectorAll('label[for]')].filter(
          (label) => !document.getElementById((label as HTMLLabelElement).htmlFor),
        ).length,
    )
  expect(await orphans()).toBe(0)

  const tours = await page.request.get(
    `${origin}/api/tours?limit=1&depth=0&where[visibility][equals]=public`,
  )
  const [tour] = ((await tours.json()) as { docs: { id: string }[] }).docs
  await page.goto(`${origin}/en/tour/${tour!.id}/edit`, { timeout: 240_000 })
  await expect(page.getByRole('radiogroup', { name: 'Visibility' })).toBeVisible()
  expect(await orphans()).toBe(0)
})
