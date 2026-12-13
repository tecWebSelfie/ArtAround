import { expect, test } from '@playwright/test'
import { requireTourFixture } from '../../helpers/tour-fixture'

/**
 * Nightly QA 2026-12-03 (area B, flow 4: Share dialog + `useCloseOnBack`).
 *
 * The open dialog owns one history entry, tagged with `history.state.__closeOnBack =
 * useId()`. A refresh keeps the browser's history entries, so the reloaded page
 * (dialog closed) sits on an entry that still carries the old marker, and
 * `useId()` is deterministic across loads of the same page: opening the dialog
 * again pushes a new entry with the SAME marker as the stale one below it.
 * Back then pops to the stale entry, `onPopState` sees `isOurs()` and returns
 * early: the first Back does nothing visible, the dialog stays open.
 *
 * Correct behaviour: open Share, refresh, open Share again, press Back: the
 * dialog closes and the visitor stays on the page.
 */
test.setTimeout(120_000)

test('Back closes a Share dialog opened after a refresh that happened with the dialog open', async ({
  page,
}) => {
  const fixture = requireTourFixture()
  const origin = new URL(fixture.url).origin
  const museumURL = `${origin}/en/museum/${fixture.museumId}`
  await page.goto(`${origin}/en/navigator`, { waitUntil: 'networkidle' })
  await page.goto(museumURL, { waitUntil: 'networkidle' })

  const share = page.getByRole('button', { name: 'Share', exact: true }).first()
  const dialog = page.getByRole('dialog')
  await share.click()
  await expect(dialog).toBeVisible()
  await page.reload({ waitUntil: 'networkidle' })
  await expect(dialog).toHaveCount(0)

  await share.click()
  await expect(dialog).toBeVisible()
  await page.goBack()
  await expect(dialog).toHaveCount(0)
  await expect(page).toHaveURL(museumURL)
})
