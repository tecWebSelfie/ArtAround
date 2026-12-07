import { expect, test, type Page } from '@playwright/test'
import { requireTourFixture } from '../helpers/tour-fixture'

/**
 * The room AppShellMain keeps under a page for the fixed footer
 * (`--app-shell-footer-offset`, globals.css): the footer's height where a
 * footer shows, none where it steps aside. Mantine sets 64px on :root at
 * every width, so from md, where the tour page's action moves inline
 * (`ActionFooter inlineFrom="md"`), a blank 64px band sat under the page.
 * Needs `pnpm seed:e2e` and a dev server (the config reuses the running one).
 */

/** AppShellMain's bottom padding and the visible footers' heights. */
async function reservation(page: Page) {
  return page.evaluate(() => {
    const main = document.querySelector('.mantine-AppShell-main')!
    const footers = [...document.querySelectorAll('.mantine-AppShell-footer')].filter(
      (footer) => getComputedStyle(footer).display !== 'none',
    )
    return {
      room: parseFloat(getComputedStyle(main).paddingBottom),
      footer: footers.reduce((sum, footer) => sum + footer.getBoundingClientRect().height, 0),
    }
  })
}

test.describe('the room kept for the footer', () => {
  for (const [label, viewport] of [
    ['a phone, with the action in the footer', { width: 390, height: 844 }],
    ['a desktop, with the action inline', { width: 1280, height: 800 }],
  ] as const) {
    test(`on the tour page matches its footer, on ${label}`, async ({ page }) => {
      const fixture = requireTourFixture()
      await page.setViewportSize(viewport)
      await page.goto(`${new URL(fixture.url).origin}/en/tour/${fixture.tourId}`)
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible({ timeout: 60_000 })
      const { room, footer } = await reservation(page)
      expect(room).toBe(footer)
      // The phone keeps its 64px footer; the desktop shows none.
      expect(footer).toBe(viewport.width < 992 ? 64 : 0)
    })
  }
})
