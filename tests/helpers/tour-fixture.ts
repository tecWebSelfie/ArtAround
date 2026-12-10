import { test, type Page } from '@playwright/test'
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

/**
 * Opens the tour's next stop: the dock's "Open stop N" once the visitor
 * has a position (the way forward waits for one), else the current stop in
 * the tour's timeline, which opens the same content.
 */
export async function openNextStop(page: Page) {
  const lead = page.getByRole('button', { name: /^Open stop \d+$/ })
  if (await lead.isVisible()) return lead.click()
  await page
    .getByRole('list', { name: 'Tour progress' })
    .locator('[aria-current="step"] button')
    .click()
}

/** The tour's next stop can be opened (the dock's lead or the timeline's current stop). */
export function nextStopControl(page: Page) {
  return page
    .getByRole('button', { name: /^Open stop \d+$/ })
    .or(page.getByRole('list', { name: 'Tour progress' }).locator('[aria-current="step"] button'))
}
