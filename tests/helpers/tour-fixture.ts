import { expect, test, type Page } from '@playwright/test'
import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'

/**
 * The seeded tour-navigation fixture shared by the e2e specs that need a real
 * museum map (tour navigation, QR, guidance, voice, expansion, group tours).
 *
 * `pnpm seed:e2e` (base seed, then scripts/seed-tour-navigation.ts) creates it
 * idempotently and writes `.e2e-fixtures/tour-navigation-fixture.json`; every
 * spec reads that one file, so no environment variable has to be copied from
 * the seed's output. `TOUR_NAVIGATION_URL` still overrides the start URL (e.g.
 * another host or tour).
 */
export type TourFixture = {
  museumId: string
  tourId: string
  /**
   * A tour of the same museum whose middle stop is unavailable (about no
   * object): navigation must show only the two visitable stops around it.
   */
  unavailableTourId?: string
  /** A tour of the same museum with no visitable stop: listed nowhere, no "Start tour". */
  emptyTourId?: string
  /** Object 1 is in the West hall; Objects 2 and 3 are in the East hall. */
  objectIds: string[]
  /** The tour's first step: `…/museum/[id]/navigation/tour/[tourId]/0`. */
  url: string
}

const fixturePath = resolve('.e2e-fixtures/tour-navigation-fixture.json')

const fromFile = existsSync(fixturePath)
  ? (JSON.parse(readFileSync(fixturePath, 'utf8')) as TourFixture)
  : null

export const tourFixture: TourFixture | null = fromFile && {
  ...fromFile,
  url: process.env.TOUR_NAVIGATION_URL ?? fromFile.url,
}

const MISSING = 'No tour fixture: run `pnpm seed:e2e` first.'

/**
 * Call in `test.beforeEach`. Locally a missing seed skips the spec with the
 * command to run. In CI it fails instead: a suite that skips everything it
 * can't set up would report green while testing nothing.
 */
export function requireTourFixture(): TourFixture {
  if (tourFixture) return tourFixture
  if (process.env.CI) throw new Error(MISSING)
  test.skip(true, MISSING)
  // Unreachable: `test.skip(true)` stops the test.
  throw new Error(MISSING)
}

/**
 * The scanner's button: the dock's "I'm by a work" (on a device that can
 * scan: `showQrToCamera` plays one), or, while "Where are you?" is opened
 * (no confirmed position yet), the prompt's own, which replaces it.
 */
export const SCAN_BUTTON = /^(I'm by a work|Scan the QR code by a work)$/

/** Below Mantine's `md` the timeline is a drop-down (`StopsDropdown`). */
const isPhone = (page: Page) => (page.viewportSize()?.width ?? 1280) < 768
const stopsList = (page: Page) => page.getByRole('dialog', { name: 'All the stops' })

/**
 * The control that opens the tour's next stop, chosen by the page's URL, not
 * by what happens to be rendered yet: with a position (`at`) the dock's
 * "Open stop N" (the way forward waits for one), else the current stop in
 * the tour's timeline, which opens the same content. On a phone the timeline
 * is a list to drop down first (`showNextStop`). A group guest has neither
 * (the timeline is read-only text), so it matches nothing.
 */
export function nextStopControl(page: Page) {
  if (new URL(page.url()).searchParams.has('at'))
    return page.getByRole('button', { name: /^Open stop \d+$/ })
  const timeline = isPhone(page)
    ? stopsList(page)
    : page.getByRole('list', { name: 'Tour progress' })
  return timeline.locator('[aria-current="step"]').getByRole('button')
}

/** Brings `nextStopControl` on screen, dropping down a phone's list of stops. */
export async function showNextStop(page: Page, options: { timeout?: number } = {}) {
  await expect(async () => {
    const control = nextStopControl(page)
    const folded = isPhone(page) && !new URL(page.url()).searchParams.has('at')
    // Only while closed: a second press would fold the list again.
    if (folded && !(await stopsList(page).isVisible()))
      await page.getByRole('button', { name: /All the stops/ }).click({ timeout: 1_000 })
    await expect(control).toBeVisible({ timeout: 1_000 })
  }).toPass(options)
}

/**
 * Opens the tour's next stop (`nextStopControl`). Pass a short `timeout`
 * inside a retry loop, so a click lost before hydration fails fast.
 */
export async function openNextStop(page: Page, options: { timeout?: number } = {}) {
  await showNextStop(page, options)
  await nextStopControl(page).click(options)
  // The list folds as the stop's own dialog opens: leave only that one.
  await expect(stopsList(page)).toBeHidden()
}
