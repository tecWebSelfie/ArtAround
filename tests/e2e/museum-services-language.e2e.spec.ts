import { expect, test } from '@playwright/test'

/**
 * A museum page's service badges speak the page's language. Regression: they
 * used the markers' English fallback names, so the deployed Italian pages
 * said "Toilets" and "Info point". Needs the base seed's Pinacoteca, whose
 * map has every service, and a dev server.
 */
const origin = 'http://localhost:3000'

test('the service badges of an Italian museum page are named, in Italian', async ({
  page,
  request,
}) => {
  test.setTimeout(180_000)
  const found = await request.get(
    `${origin}/api/museums?where[name][equals]=Pinacoteca Nazionale di Bologna&depth=0&limit=1`,
  )
  const museumId = ((await found.json()) as { docs: { id: string }[] }).docs[0]?.id
  expect(museumId, 'the Pinacoteca (pnpm seed)').toBeTruthy()
  await page.goto(`${origin}/it/museum/${museumId}`, { timeout: 120_000 })
  // Visible names, without hovering. Regression: they were overlapping icon
  // discs named only by a hover tooltip, so a phone showed no names at all.
  const services = page.getByRole('list').filter({ has: page.getByText('Bagni', { exact: true }) })
  await expect(services.getByText('Bagni', { exact: true })).toBeVisible({ timeout: 60_000 })
  await expect(services.getByText('Punto informazioni', { exact: true })).toBeVisible()
  await expect(services.getByText('Toilets', { exact: true })).toHaveCount(0)
})

/**
 * The same for the map's 3D marker badges (their names and tooltips). Read on
 * the information point: the map opens on the ground floor and shows only its
 * markers (`useOnShownFloor`), while the toilets are downstairs.
 */
test("the museum map's marker badges are in Italian", async ({ page, request }) => {
  test.setTimeout(240_000)
  const found = await request.get(
    `${origin}/api/museums?where[name][equals]=Pinacoteca Nazionale di Bologna&depth=0&limit=1`,
  )
  const museumId = ((await found.json()) as { docs: { id: string }[] }).docs[0]?.id
  expect(museumId, 'the Pinacoteca (pnpm seed)').toBeTruthy()
  await page.goto(`${origin}/it/museum/${museumId}/navigation`, { timeout: 120_000 })
  await expect(page.locator('span[title="Punto informazioni"]').first()).toBeAttached({
    timeout: 90_000,
  })
  // An image to assistive technology, which a bare span with a name is not.
  // Asked of the ground floor's info point: the map opens on the ground
  // floor and hides the others, and the toilets are only in the basement.
  // Hidden ones count: the map hides a label that overlaps another.
  await expect(
    page.getByRole('img', { name: 'Punto informazioni', includeHidden: true }).first(),
  ).toBeAttached({ timeout: 30_000 })
  await expect(page.locator('span[title="Uscita"]').first()).toBeAttached()
  await expect(page.locator('span[title="Info point"], span[title="Exit"]')).toHaveCount(0)
})
