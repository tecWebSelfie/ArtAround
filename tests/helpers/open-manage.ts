import { expect, type Page } from '@playwright/test'

/**
 * Presses one action of the "Manage" panel, the pencil beside the title of the
 * museum, content, object and tour pages (`ActionsPanel`). A click before
 * hydration opens nothing, so "Manage" is pressed until the panel is there.
 */
export async function chooseFromManage(
  page: Page,
  /** The panel row's name; it goes on with the row's description, so anchor its start only. */
  action: RegExp,
  /** "Manage" in the page's language. */
  manage = 'Manage',
) {
  const row = page.getByRole('dialog').getByRole('button', { name: action })
  await expect(async () => {
    if (!(await row.isVisible()))
      await page.getByRole('button', { name: manage, exact: true }).click({ timeout: 5_000 })
    await expect(row).toBeVisible({ timeout: 2_000 })
  }).toPass({ timeout: 90_000 })
  await row.click()
}
