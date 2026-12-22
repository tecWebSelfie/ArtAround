import { expect as baseExpect, test, type Page } from '@playwright/test'
import { requireTourFixture, tourFixture } from '../helpers/tour-fixture'

const expect = baseExpect.configure({ timeout: 30_000 })

// The seeded tour's first step (tests/helpers/tour-fixture.ts): run
// scripts/seed-tour-navigation.ts once; TOUR_NAVIGATION_URL overrides it.
const tourURL = tourFixture?.url
test.beforeEach(() => {
  requireTourFixture()
})
test.setTimeout(300_000)

// The map's own canvas, inside `main` (nothing outside it is the map).
const mapCanvas = (page: Page) => page.getByRole('main').locator('canvas')

test('shows the map on desktop and mobile', async ({ page }) => {
  await page.goto(tourURL!, { waitUntil: 'domcontentloaded' })
  await expect(mapCanvas(page)).toBeVisible({ timeout: 60_000 })
  await page.setViewportSize({ width: 390, height: 844 })
  await expect(mapCanvas(page)).toBeVisible()
  await page.setViewportSize({ width: 1280, height: 800 })
  await expect(mapCanvas(page)).toBeVisible()
})

// The bars float as cards over a full-screen map (NavigationDock): on a phone
// held upright the dock is one card of two rows, the directions over voice ·
// way forward · find, and held sideways one row, as on desktop. The header
// shows the current stop, which drops down the list of them all.
test('floats the header and the dock over a full-screen map on a phone', async ({ page }) => {
  const fixture = requireTourFixture()
  await page.setViewportSize({ width: 390, height: 844 })
  // From the second stop's work: a route (so a step to read) to the first.
  await page.goto(`${tourURL!}?at=${fixture.objectIds[1]}`, { waitUntil: 'domcontentloaded' })
  await expect(mapCanvas(page)).toBeVisible({ timeout: 60_000 })
  const lead = page.getByRole('button', { name: /^Open stop \d+$/ })
  const voice = page.getByRole('button', { name: 'Turn on the voice assistant' })
  const search = page.getByRole('button', { name: 'Search', exact: true })
  const directions = page.getByRole('button', { name: 'Show all directions' })
  await expect(directions).toBeVisible({ timeout: 60_000 })
  const middle = async (locator: typeof lead) => {
    const box = (await locator.boundingBox())!
    return { x: box.x + box.width / 2, y: box.y + box.height / 2 }
  }
  const map = (await mapCanvas(page).boundingBox())!
  expect([map.y, map.height]).toEqual([0, 844])
  // Regression: focusing a pin near the edge scrolled the canvas's container.
  expect(
    await mapCanvas(page).evaluate(
      (canvas) => getComputedStyle(canvas.parentElement!.parentElement!).overflow,
    ),
  ).toBe('clip')
  // Two rows: voice, the way forward and find in one, the directions above it.
  let [v, l, s, d] = await Promise.all([voice, lead, search, directions].map(middle))
  expect(Math.abs(v!.y - l!.y)).toBeLessThan(2)
  expect(Math.abs(s!.y - l!.y)).toBeLessThan(2)
  expect(v!.x).toBeLessThan(l!.x)
  expect(l!.x).toBeLessThan(s!.x)
  expect(d!.y).toBeLessThan(l!.y - 40)
  // Every stop in a list, open at the current one; choosing one opens it
  // without moving the tour on.
  await page.getByRole('button', { name: /All the stops/ }).click()
  const stops = page.getByRole('dialog', { name: 'All the stops' })
  await expect(stops.locator('[aria-current="step"]')).toContainText('First stop')
  await stops.getByRole('button', { name: /Second stop/ }).click()
  await expect(stops).toBeHidden()
  // A dev server compiles the stop's page on its first opening.
  await expect(page).toHaveURL(/\/0\/content\//, { timeout: 90_000 })
  await page.getByRole('button', { name: 'Close', exact: true }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  // Held sideways: everything in one row.
  await page.setViewportSize({ width: 844, height: 390 })
  await expect
    .poll(async () => Math.abs((await middle(directions)).y - (await middle(lead)).y))
    .toBeLessThan(2)
  ;[v, l, s, d] = await Promise.all([voice, lead, search, directions].map(middle))
  expect(v!.x).toBeLessThan(d!.x)
  expect(d!.x).toBeLessThan(l!.x)
  expect(l!.x).toBeLessThan(s!.x)
})

// Product rule: an unavailable stop is intercepted before navigation and never
// shown (no "Skipped" badge, no blocking modal). The fixture's second tour has
// a stop about no object between its two real ones (scripts/seed-tour-navigation.ts):
// the visitor sees a two-stop tour, and every cursor counts those two.
test('shows and counts only the visitable stops of a tour with an unavailable one', async ({
  page,
}) => {
  const fixture = requireTourFixture()
  if (!fixture.unavailableTourId) {
    if (process.env.CI) throw new Error('Fixture without the unavailable-stop tour: pnpm seed:e2e')
    test.skip(true, 'Fixture without the unavailable-stop tour: run `pnpm seed:e2e` again.')
  }
  const base = `${new URL(fixture.url).origin}/en/museum/${fixture.museumId}/navigation/tour/${fixture.unavailableTourId}`
  await page.goto(`${base}/0`, { waitUntil: 'domcontentloaded' })
  await expect(mapCanvas(page)).toBeVisible({ timeout: 60_000 })
  await expect(page.getByText(/Stop 1 of 2/)).toBeVisible()
  // Both visitable stops are in the stepper; the unavailable one is nowhere,
  // and nothing announces it (no badge, no modal).
  await expect(page.getByText('[DEV] Tour navigation: First stop', { exact: true })).toBeVisible()
  await expect(page.getByText('[DEV] Tour navigation: Second stop', { exact: true })).toBeVisible()
  await expect(
    page.getByText('[DEV] Tour navigation: Unavailable stop', { exact: true }),
  ).toHaveCount(0)
  await expect(page.getByText('Skipped')).toHaveCount(0)
  await expect(page.getByRole('dialog')).toHaveCount(0)
  // The cursor indexes the visitable list: step 1 is the second real stop.
  await page.goto(`${base}/1`, { waitUntil: 'domcontentloaded' })
  await expect(page.getByText(/Stop 2 of 2/)).toBeVisible()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await page.goto(`${base}/2`, { waitUntil: 'domcontentloaded' })
  await expect(page.getByText('All 2 stops visited')).toBeVisible()
  // A stale cursor (a bookmark from before a stop was removed, or the old
  // three-stop numbering) lands on the completed step instead of an error.
  await page.goto(`${base}/3?at=${fixture.objectIds[0]}`, { waitUntil: 'domcontentloaded' })
  await expect(page).toHaveURL(`${base}/2?at=${fixture.objectIds[0]}`)
  await expect(page.getByText('All 2 stops visited')).toBeVisible()
})

// A tour whose every stop is unavailable (seeded: two contents about no
// object) is listed nowhere, and its own link still opens a page that offers
// no "Start tour" (src/features/tour-navigation/lib/visitable-stops.ts).
test('hides a tour with no visitable stop from the museum page and never offers to start it', async ({
  page,
}) => {
  const fixture = requireTourFixture()
  if (!fixture.emptyTourId) {
    if (process.env.CI) throw new Error('Fixture without the empty tour: pnpm seed:e2e')
    test.skip(true, 'Fixture without the empty tour: run `pnpm seed:e2e` again.')
  }
  const origin = new URL(fixture.url).origin
  await page.goto(`${origin}/en/museum/${fixture.museumId}`, { waitUntil: 'domcontentloaded' })
  await expect(page.getByText('with an unavailable stop').first()).toBeVisible()
  await expect(page.getByText('with no visitable stop')).toHaveCount(0)

  await page.goto(`${origin}/en/tour/${fixture.emptyTourId}`, { waitUntil: 'domcontentloaded' })
  await expect(page.getByText('This tour has no stops to visit right now.')).toBeVisible()
  await expect(page.getByRole('link', { name: /Start tour/ })).toHaveCount(0)
  // Its start page sends the visitor back to the tour page.
  await page.goto(
    `${origin}/en/museum/${fixture.museumId}/navigation/tour/${fixture.emptyTourId}`,
    {
      waitUntil: 'domcontentloaded',
    },
  )
  await expect(page).toHaveURL(`${origin}/en/tour/${fixture.emptyTourId}`)
})

test('keeps side exploration separate, shares position through reload, and completes both stops', async ({
  page,
}) => {
  const renderingErrors: string[] = []
  page.on('console', (message) => {
    if (
      message.type() === 'error' &&
      /Material .*not compatible|Render pass failed|Fallback render failed/.test(message.text())
    ) {
      renderingErrors.push(message.text())
    }
  })
  await page.goto(tourURL!, { waitUntil: 'domcontentloaded' })
  await expect(mapCanvas(page)).toBeVisible({ timeout: 60_000 })
  // Search: the map's tool, or "Where are you?"'s own while it is opened
  // (no confirmed position yet), which replaces it.
  await page.getByRole('button', { name: /^(Search|Pick the work in front of you)$/ }).click()
  await page.getByRole('textbox', { name: 'Search', exact: true }).fill('Object 3')
  await page
    .getByRole('button', { name: '[DEV] Tour navigation: Object 3 Object', exact: true })
    .click()
  await expect(page.getByRole('dialog')).toBeVisible()
  await expect(page).toHaveURL(/\/navigation\/tour\/[^/]+\/0\/object\//)
  await page
    .getByRole('button', { name: '[DEV] Tour navigation: Side discovery', exact: true })
    .click()
  await expect(page).toHaveURL(/\/navigation\/tour\/[^/]+\/0\/content\//)
  await expect(page.getByRole('button', { name: 'Go to next step' })).toHaveCount(0)
  await page.getByRole('button', { name: 'Set as my position', exact: true }).click()
  await expect(page).toHaveURL(/\/navigation\/tour\/[^/]+\/0\?at=/)
  const position = new URL(page.url()).searchParams.get('at')
  await page.reload({ waitUntil: 'domcontentloaded' })
  await expect(page.getByRole('button', { name: /^Open stop \d+$/ })).toBeVisible()
  expect(new URL(page.url()).searchParams.get('at')).toBe(position)
  // A click right after the reload can land before hydration: retry it.
  await expect(async () => {
    if (!(await page.getByRole('dialog').isVisible())) {
      await page.getByRole('button', { name: /^Open stop \d+$/ }).click({ timeout: 2_000 })
    }
    await expect(page).toHaveURL(/\/navigation\/tour\/[^/]+\/0\/open\?at=/, { timeout: 5_000 })
  }).toPass({ timeout: 60_000 })
  await page.getByRole('button', { name: 'Go to next step' }).click()
  await expect(page).toHaveURL(/\/navigation\/tour\/[^/]+\/1\?at=/)
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await page.getByRole('button', { name: /^Open stop \d+$/ }).click()
  // The seed gives the fixture tour a quiz: completing its last stop opens it.
  await page.getByRole('button', { name: 'Complete and go to the quiz' }).click()
  await expect(page).toHaveURL(/\/quiz\?.*from=2/)
  if (/\/navigation\/tour\/[^/]+\/2(?:[/?]|$)/.test(page.url())) {
    await expect(page.getByText('Tour completed', { exact: true })).toBeVisible()
  }
  expect(renderingErrors).toEqual([])
})
