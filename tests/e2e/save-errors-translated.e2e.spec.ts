import { expect, test } from '@playwright/test'

/**
 * Regression: a refused save showed the server's English validation message
 * ("You already have a content with this title.") on every language's page.
 * The refusal is stubbed with Playwright's `page.route`: nothing is saved.
 */
const origin = 'http://localhost:3000'

test("a refused save is explained in the page's language", async ({ page }) => {
  test.setTimeout(300_000)
  // Local e2e fixture account, author of the fixture content.
  await page.request.post(`${origin}/api/users/login`, {
    data: { username: 'dev', password: 'test' },
  })
  const contents = await page.request.get(
    `${origin}/api/contents?limit=1&depth=0&where[title][like]=[DEV] Tour navigation`,
  )
  const [content] = ((await contents.json()) as { docs: { id: string }[] }).docs
  await page.route(`**/api/contents/${content!.id}**`, (route) =>
    route.request().method() === 'PATCH'
      ? route.fulfill({
          status: 400,
          contentType: 'application/json',
          body: JSON.stringify({
            errors: [
              {
                name: 'ValidationError',
                data: {
                  collection: 'contents',
                  errors: [
                    { path: 'title', message: 'You already have a content with this title.' },
                  ],
                },
                message: 'The following field is invalid: title',
              },
            ],
          }),
        })
      : route.continue(),
  )
  await page.goto(`${origin}/it/content/${content!.id}`, { timeout: 240_000 })
  // A click before hydration opens nothing: retry until the panel is there.
  const edit = page.getByRole('button', { name: /^Modifica il contenuto/ })
  await expect(async () => {
    if (!(await edit.isVisible()))
      await page.getByRole('button', { name: 'Gestisci' }).click({ timeout: 5_000 })
    await expect(edit).toBeVisible({ timeout: 2_000 })
  }).toPass({ timeout: 90_000 })
  await edit.click()
  await page.getByRole('button', { name: 'Salva' }).click()
  await expect(page.getByText('Hai già un contenuto con questo titolo.')).toBeVisible()
  await expect(page.getByText(/already have a content/)).toHaveCount(0)
})
