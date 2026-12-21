import { expect, Page, test } from '@playwright/test'
import { requireTourFixture } from '../helpers/tour-fixture'

const origin = 'http://localhost:3000'

/**
 * Back affordances that follow the app's navigation flow. The editor Cancel
 * buttons leave for their page's parent — never a raw `router.back()`, which
 * can leave the app when the editor was opened from a shared link — and the
 * quiz's way out is an explicit Close that keeps the answers, while the
 * browser's Back walks the questions (one pushed history entry per `?q=`).
 */
test.describe('Back navigation', () => {
  let page: Page

  test.beforeAll(async ({ browser }) => {
    const context = await browser.newContext()
    page = await context.newPage()
    // The base seed's dev/test super admin (`pnpm seed:e2e`): the editor pages
    // redirect to sign-in without a session.
    const login = await page.request.post(`${origin}/api/users/login`, {
      data: { username: 'dev', password: 'test' },
    })
    expect(login.status()).toBe(200)
  })

  test('editor Cancel leaves for the tour page, not the history', async () => {
    const { tourId } = requireTourFixture()
    test.setTimeout(180_000)
    // Direct visit, as if the editor URL had been shared: no in-app history.
    await page.goto(`${origin}/en/tour/${tourId}/edit`, { timeout: 120_000 })
    await expect(page.getByRole('heading', { name: 'Edit tour' })).toBeVisible()
    await page.getByRole('button', { name: 'Cancel' }).click()
    // A dev server compiles the target route on the first push there; CI's
    // production build is warm. The URL commit waits for that compile.
    await expect(page).toHaveURL(`${origin}/en/tour/${tourId}`, { timeout: 60_000 })
  })

  test('museum Cancel leaves for the navigator', async () => {
    test.setTimeout(180_000)
    await page.goto(`${origin}/en/museum/new`, { timeout: 120_000 })
    await expect(page.getByRole('heading', { name: 'New museum' })).toBeVisible()
    await page.getByRole('button', { name: 'Cancel' }).click()
    await expect(page).toHaveURL(`${origin}/en/navigator`)
  })

  test('Cancel from a new tour stop restores the tour editor draft', async () => {
    const { tourId } = requireTourFixture()
    test.setTimeout(180_000)
    const marker = 'Draft kept through Cancel'
    await page.goto(`${origin}/en/tour/${tourId}/edit`, { timeout: 120_000 })
    await page.getByLabel('Title').fill(marker)
    // "Write a new content" is a Mantine Button rendered as a Link: role link.
    await page.getByRole('link', { name: 'Write a new content' }).click()
    await expect(page).toHaveURL(/\/en\/content\/new\?/, { timeout: 120_000 })
    await page.getByRole('button', { name: 'Cancel' }).click()
    // Back on the editor with the draft restored (?draft=1, then normalized
    // away). The pre-fix router.back() lost these edits instead.
    await expect(page).toHaveURL(new RegExp(`/en/tour/${tourId}/edit(\\?|$)`), {
      timeout: 60_000,
    })
    await expect(page.getByLabel('Title')).toHaveValue(marker, { timeout: 30_000 })
  })

  // Leaving for a stop and coming back with the browser's Back (or a phone's
  // back gesture) keeps the draft, as the pages' own ways back do. Before the
  // fix the editor reopened empty and overwrote the stored draft.
  for (const { link, destination } of [
    { link: 'Browse contents', destination: /\/en\/search\/contents\?/ },
    { link: 'Write a new content', destination: /\/en\/content\/new\?/ },
  ]) {
    test(`Back from "${link}" restores the new tour's draft`, async ({ context }) => {
      const { museumId } = requireTourFixture()
      test.setTimeout(180_000)
      // The shared page's session, in a tab with only this visit in its history.
      await context.addCookies(await page.context().cookies())
      const tab = await context.newPage()
      const marker = `Draft kept through Back: ${link}`
      const editorUrl = `${origin}/en/tour/new?museum=${museumId}`
      await tab.goto(editorUrl, { timeout: 120_000 })
      await tab.getByLabel('Title').fill(marker)
      await tab.getByRole('link', { name: link }).click()
      await expect(tab).toHaveURL(destination, { timeout: 120_000 })
      await tab.goBack()
      // Restored, then the round-trip parameter is normalized away.
      await expect(tab.getByLabel('Title')).toHaveValue(marker, { timeout: 30_000 })
      await expect(tab).toHaveURL(editorUrl)
    })
  }

  // The cover just chosen is a file, which the stored draft can't hold: before
  // the fix it was gone after choosing a stop, whichever way the author returned.
  test("the new tour's chosen cover survives leaving to add a stop", async ({ context }) => {
    const { museumId } = requireTourFixture()
    test.setTimeout(180_000)
    await context.addCookies(await page.context().cookies())
    const tab = await context.newPage()
    const editorUrl = `${origin}/en/tour/new?museum=${museumId}`
    await tab.goto(editorUrl, { timeout: 120_000 })
    await tab.locator('input[type="file"]').setInputFiles({
      name: 'cover.png',
      mimeType: 'image/png',
      buffer: Buffer.from(
        'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
        'base64',
      ),
    })
    const removeCover = tab.getByRole('button', { name: 'Remove image' })
    await expect(removeCover).toBeVisible()

    await tab.getByRole('link', { name: 'Browse contents' }).click()
    await tab.getByRole('link', { name: 'Back to the tour' }).click({ timeout: 120_000 })
    await expect(tab).toHaveURL(editorUrl, { timeout: 60_000 })
    await expect(removeCover).toBeVisible()

    await tab.getByRole('link', { name: 'Write a new content' }).click()
    await expect(tab).toHaveURL(/\/en\/content\/new\?/, { timeout: 120_000 })
    await tab.goBack()
    await expect(tab).toHaveURL(editorUrl, { timeout: 60_000 })
    await expect(removeCover).toBeVisible()

    // Cancel drops the draft, cover included: a new visit starts empty.
    await tab.getByRole('button', { name: 'Cancel' }).click()
    await expect(tab).toHaveURL(`${origin}/en/museum/${museumId}`, { timeout: 60_000 })
    await tab.goBack()
    await expect(tab.getByRole('heading', { name: 'New tour' })).toBeVisible({ timeout: 60_000 })
    await expect(removeCover).toBeHidden()
  })

  // The share dialog takes one history entry of its own (`useCloseOnBack`):
  // Back (browser, Android, iOS swipe) closes it on the page it was opened
  // from, and only the next Back leaves. Before the fix, Back left the page
  // with the dialog still open.
  test('Back closes the share dialog, then leaves the page', async () => {
    const { tourId } = requireTourFixture()
    test.setTimeout(180_000)
    await page.goto(`${origin}/en/navigator`, { timeout: 120_000 })
    const tourUrl = `${origin}/en/tour/${tourId}`
    await page.goto(tourUrl, { timeout: 120_000 })
    await page.getByRole('button', { name: 'Share' }).click()
    const dialog = page.getByRole('dialog', { name: 'Share' })
    await expect(dialog).toBeVisible()
    await page.goBack()
    await expect(dialog).toBeHidden()
    await expect(page).toHaveURL(tourUrl)
    // The page is still live: the dialog opens again, and Back closes it again.
    await page.getByRole('button', { name: 'Share' }).click()
    await expect(dialog).toBeVisible()
    await page.goBack()
    await expect(dialog).toBeHidden()
    await expect(page).toHaveURL(tourUrl)
    await page.goBack()
    await expect(page).toHaveURL(`${origin}/en/navigator`)
  })

  test('closing the share dialog another way leaves no extra history entry', async () => {
    const { tourId } = requireTourFixture()
    test.setTimeout(180_000)
    await page.goto(`${origin}/en/navigator`, { timeout: 120_000 })
    const tourUrl = `${origin}/en/tour/${tourId}`
    await page.goto(tourUrl, { timeout: 120_000 })
    // The tab's place in its history (Navigation API, Chromium).
    const historyIndex = () =>
      page.evaluate(
        () =>
          (window as { navigation?: { currentEntry?: { index: number } } }).navigation?.currentEntry
            ?.index,
      )
    const tourIndex = await historyIndex()
    await page.getByRole('button', { name: 'Share' }).click()
    const dialog = page.getByRole('dialog', { name: 'Share' })
    await expect(dialog).toBeVisible()
    await expect.poll(historyIndex).toBe(tourIndex! + 1)
    await page.keyboard.press('Escape')
    await expect(dialog).toBeHidden()
    // The dialog's entry is taken back on close (an async traversal: wait for
    // it), so one Back leaves the tour.
    await expect.poll(historyIndex).toBe(tourIndex)
    await expect(page).toHaveURL(tourUrl)
    await page.goBack()
    await expect(page).toHaveURL(`${origin}/en/navigator`)
  })

  test('the quiz way out is a Close: the map, with progress kept', async () => {
    const { tourId, museumId } = requireTourFixture()
    test.setTimeout(180_000)
    await page.goto(`${origin}/en/tour/${tourId}/quiz`, { timeout: 120_000 })
    await page.getByRole('button', { name: 'Start the quiz' }).click()
    await expect(page).toHaveURL(/\/quiz\?q=1$/)
    // Answer question 1 (any option locks in; questions arrive shuffled).
    const answers = page
      .getByRole('group', { name: /Which hall|How many stops/ })
      .getByRole('button')
    await answers.first().click()
    await expect(page.getByText(/Correct!|Not quite\./).first()).toBeVisible()
    // The header's X (not a back arrow) leaves for the tour's map at the cursor.
    await page.getByLabel('Leave the quiz and return to the map').click()
    await expect(page).toHaveURL(
      new RegExp(`/en/museum/${museumId}/navigation/tour/${tourId}/\\d+`),
      // The map route compiles on its first visit under `next dev`.
      { timeout: 90_000 },
    )
    // Progress survives the exit: the intro offers to resume at question 2.
    await page.goto(`${origin}/en/tour/${tourId}/quiz`, { timeout: 120_000 })
    await expect(page.getByRole('button', { name: /Resume at question 2/ })).toBeVisible({
      timeout: 30_000,
    })
  })

  // A free visit (no tour) hides the site header over the map, so its own
  // header must offer a way out: before the fix it had none, and leaving the
  // map took typing a URL.
  test('free navigation leaves the map for the museum page', async ({ context }) => {
    const { museumId } = requireTourFixture()
    test.setTimeout(180_000)
    // A fresh tab: the X walks back through the tab's history, which the
    // shared page has filled with the earlier tests' pages.
    const page = await context.newPage()
    await page.goto(`${origin}/en/museum/${museumId}/navigation`, { timeout: 120_000 })
    // The header is a named landmark (it was a group, outside every landmark).
    const region = page.getByRole('region', { name: 'Museum navigation' })
    // Implicit, from a named section: ARIA allows no explicit `region` role
    // on a <header> (axe: aria-allowed-role).
    await expect(region).not.toHaveAttribute('role', /.*/)
    await region.getByRole('link', { name: 'Leave the map' }).click()
    await expect(page).toHaveURL(`${origin}/en/museum/${museumId}`, { timeout: 60_000 })
  })

  // The map's X used to push the tour page, so that page's Back (a history
  // step) went straight into the map again: X and Back looped, and the
  // navigator or marketplace were reachable only by typing a URL. Leaving
  // returns to the page the visit was opened from instead, and Back from
  // there never re-enters a map.
  test('leaving a tour map never loops back into it', async ({ context }) => {
    const { museumId, tourId, url } = requireTourFixture()
    test.setTimeout(240_000)
    // A fresh tab, with only this visit in its history (see above).
    const page = await context.newPage()
    const tourPage = `${origin}/en/tour/${tourId}`
    await page.goto(tourPage, { timeout: 120_000 })
    await page.goto(url, { timeout: 120_000 })
    await page.getByRole('link', { name: 'Leave the tour' }).click()
    await expect(page).toHaveURL(tourPage, { timeout: 60_000 })
    await page.getByRole('link', { name: 'Back', exact: true }).click()
    await expect(page).toHaveURL(`${origin}/en/museum/${museumId}`, { timeout: 60_000 })
  })

  // With no earlier page of the app (a QR code, a shared link), the X opens
  // the visit's home, the tour's start page, whose Back leads up from there.
  test('a tour map opened from outside leaves for its start page', async ({ context }) => {
    const { museumId, tourId, url } = requireTourFixture()
    test.setTimeout(180_000)
    const page = await context.newPage()
    await page.goto(url, { timeout: 120_000 })
    await page.getByRole('link', { name: 'Leave the tour' }).click()
    await expect(page).toHaveURL(`${origin}/en/museum/${museumId}/navigation/tour/${tourId}`, {
      timeout: 60_000,
    })
  })
})
