import { expect, test } from '@playwright/test'

/**
 * Regression: on a 320px phone the owner's Edit and Delete buttons next to a
 * section title stayed on the title's row whatever the language: in Greek
 * ("Επεξεργασία", "Διαγραφή") they pushed the content page 82px wider than
 * the screen, so the page scrolled sideways and Delete sat off screen.
 * They are now behind one "Manage" button, which must fit too.
 */
const origin = 'http://localhost:3000'

test.use({ viewport: { width: 320, height: 700 } })

for (const lng of ['el', 'hu']) {
  test(`the owner's actions fit a 320px screen in ${lng}`, async ({ page }) => {
    test.setTimeout(300_000)
    // Local e2e fixture account, author of the fixture content.
    await page.request.post(`${origin}/api/users/login`, {
      data: { username: 'dev', password: 'test' },
    })
    const contents = await page.request.get(
      `${origin}/api/contents?limit=1&depth=0&where[title][like]=[DEV] Tour navigation`,
    )
    const [content] = ((await contents.json()) as { docs: { id: string }[] }).docs
    await page.goto(`${origin}/${lng}/content/${content!.id}`)

    // By its role in the page: "Manage" is worded per language.
    const manage = page.getByRole('main').locator('button[aria-haspopup="dialog"]').first()
    await expect(manage).toBeVisible()
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    )
    expect(overflow).toBeLessThanOrEqual(0)
  })
}
