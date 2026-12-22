import { expect, test } from '@playwright/test'

/**
 * Regression: a notification's close button (Mantine's icon-only
 * `CloseButton`) had no name, so screen readers announced a bare "button"
 * next to every message. It is named "Close" in the page's language, like
 * the dialogs' ones. A refused save, stubbed with Playwright's
 * `page.route`, shows a notification: nothing is saved.
 */
const origin = 'http://localhost:3000'

test("a notification's close button is named in the page's language", async ({ page }) => {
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
          status: 500,
          contentType: 'application/json',
          body: JSON.stringify({ errors: [{ message: 'Something went wrong.' }] }),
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
  const notification = page.locator('.mantine-Notification-root')
  await expect(notification).toBeVisible()
  await expect(notification.getByRole('button')).toHaveAccessibleName('Chiudi')
})
