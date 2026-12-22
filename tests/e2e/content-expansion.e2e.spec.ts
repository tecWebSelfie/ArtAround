import { expect as baseExpect, test } from '@playwright/test'
import { requireTourFixture, tourFixture } from '../helpers/tour-fixture'

/**
 * Full-flow checks of the language-model features on the real Next app (real
 * Wikidata and Wikipedia calls, real seeded tour). The model is Groq on a
 * `next dev` you started, the AI SDK mock on the server Playwright starts
 * (AI_MOCK, src/features/ai/lib/ai-models.ts): the specs check the flow, not the prose.
 *
 * - "Tell me more" and "Simpler" in a tour content modal;
 * - "Plan my visit" from the form to the preview;
 * - "Change museum" by importing a museum config file.
 *
 * Needs `pnpm exec tsx scripts/seed-tour-navigation.ts` and a dev server.
 * Set `E2E_SCREENSHOTS=<dir>` to keep a screenshot of each screen.
 */
const expect = baseExpect.configure({ timeout: 60_000 })
// Seeded by scripts/seed-tour-navigation.ts (see tests/helpers/tour-fixture.ts).
const fixture = tourFixture
const shots = process.env.E2E_SCREENSHOTS
/** The config has no baseURL: pages live on the fixture's server. */
const at = (path: string) => `${new URL(fixture!.url).origin}${path}`
test.beforeEach(() => {
  requireTourFixture()
  test.setTimeout(300_000)
})

test('a tour content modal adds "Tell me more" text and a simpler version', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  // `/open` is the next stop's content modal.
  await page.goto(`${fixture!.url}/open`, { waitUntil: 'domcontentloaded' })
  const modal = page.getByRole('dialog')
  await modal.getByRole('button', { name: 'Curiosities' }).click()
  await expect(page).toHaveURL(/more=curiosities/)
  // The text arrives as whole paragraphs inside the modal, not as a chat.
  await expect(modal.locator('[aria-live="polite"] p').first()).toBeVisible()
  await expect(modal.locator('[aria-live="polite"]')).toHaveAttribute('aria-busy', 'false')
  // Paragraphs fade in over ~0.4 s; let them settle before the screenshot.
  if (shots) await page.waitForTimeout(600)
  if (shots) await page.screenshot({ path: `${shots}/expansion-mobile.png`, fullPage: true })

  // The reading options wait behind one button.
  await modal.getByRole('button', { name: 'Adapt the text' }).click()
  await modal.getByRole('button', { name: 'For children' }).click()
  await expect(page).toHaveURL(/audience=children/)
  await expect(page).not.toHaveURL(/more=/)
  await expect(modal.locator('[aria-live="polite"] p').first()).toBeVisible()
  if (shots) await page.screenshot({ path: `${shots}/version-mobile.png`, fullPage: true })
})

test('"Plan my visit" turns the form into a tour preview', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 })
  await page.goto(at('/en/tour/plan'), { waitUntil: 'domcontentloaded' })
  // Typing before hydration is lost (dev builds hydrate slowly): retry the
  // search until the option list answers.
  const museum = page.getByRole('combobox', { name: 'Museum' })
  await expect(async () => {
    await museum.fill('')
    await museum.fill('[DEV]')
    await expect(page.getByRole('option').first()).toBeVisible({ timeout: 1_000 })
  }).toPass({ timeout: 120_000 })
  await page.getByRole('option').first().click()
  await page.getByText('30 min').click()
  await page.getByRole('textbox', { name: 'Interests' }).fill('Something for curious kids')
  if (shots) await page.screenshot({ path: `${shots}/plan-form.png`, fullPage: true })
  await page.getByRole('button', { name: 'Plan my visit' }).click()
  await expect(page.getByRole('button', { name: 'Start the visit' })).toBeVisible()
  if (shots) await page.screenshot({ path: `${shots}/plan-preview.png`, fullPage: true })
  await page.getByRole('button', { name: 'Start the visit' }).click()
  await expect(page).toHaveURL(/\/navigation\/tour\/[a-f0-9]+\/0/)
})

test('importing a museum config file locks the app to that museum', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto(at('/en/navigator'), { waitUntil: 'domcontentloaded' })
  // A click before hydration opens nothing: retry until the dialog is up.
  await expect(async () => {
    await page.getByRole('button', { name: /^Museum: / }).click()
    await expect(page.getByRole('dialog')).toBeVisible({ timeout: 1_000 })
  }).toPass({ timeout: 120_000 })
  if (shots) await page.screenshot({ path: `${shots}/museum-switch.png` })
  const config = JSON.stringify([{ id: fixture!.museumId, name: '[DEV] Tour navigation 3' }])
  await page.locator('input[type="file"]').setInputFiles({
    name: 'museum.json',
    mimeType: 'application/json',
    buffer: Buffer.from(config),
  })
  await expect(page.getByRole('button', { name: /^Museum: / })).toHaveText(
    /\[DEV\] Tour navigation/,
  )
  // Back to global mode: "All museums" is the first row of the switch's list.
  await page.getByRole('button', { name: /^Museum: / }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'All museums' }).click()
  // The pill's visible text is the short "All" (the long form was cut on narrow
  // phones), while its accessible name keeps "All museums": assert the name.
  await expect(page.getByRole('button', { name: 'Museum: All museums' })).toBeVisible()
})
