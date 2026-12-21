import { expect, test } from '@playwright/test'
import { requireTourFixture } from '../helpers/tour-fixture'

const origin = 'http://localhost:3000'

/**
 * Adding stops from the tour editor: the quick field carries its text to the
 * full contents search, which finds the same contents (title or artwork, as
 * the field does; it used to look at titles only) and adds several at once.
 */
test('several stops found by artwork join the tour in one trip', async ({ page }) => {
  const { museumId } = requireTourFixture()
  test.setTimeout(180_000)
  const login = await page.request.post(`${origin}/api/users/login`, {
    data: { username: 'dev', password: 'test' },
  })
  expect(login.status()).toBe(200)
  const editorUrl = `${origin}/en/tour/new?museum=${museumId}`
  await page.goto(editorUrl, { timeout: 120_000 })
  await page.getByLabel('Title').fill('Two at once')

  // "Object" is in the fixture works' names, in no content's title.
  await page.getByRole('combobox', { name: 'Add a stop' }).fill('Object')
  await page.getByRole('option', { name: 'Search “Object” in all contents' }).click()
  await expect(page).toHaveURL(/\/en\/search\/contents\?.*q=Object/, { timeout: 120_000 })

  // Mantine hides the input behind its label: tick it by keyboard.
  const stops = page.getByRole('checkbox', { name: /^Add to tour: / })
  await stops.nth(0).press('Space')
  await stops.nth(1).press('Space')
  // The selection outlives a reload.
  await page.reload({ timeout: 60_000 })
  await page.getByRole('link', { name: 'Add 2 stops' }).click()

  await expect(page).toHaveURL(editorUrl, { timeout: 60_000 })
  await expect(page.getByLabel('Title')).toHaveValue('Two at once')
  await expect(page.getByRole('button', { name: 'Move up' })).toHaveCount(2)
})
