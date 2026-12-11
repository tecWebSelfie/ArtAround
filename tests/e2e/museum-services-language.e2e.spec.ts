import { expect, test } from '@playwright/test'

/**
 * A museum page's service badges speak the page's language. Regression: they
 * used the markers' English fallback names, so the deployed Italian pages
 * said "Toilets" and "Info point". Needs the base seed's Pinacoteca, whose
 * map has every service, and a dev server.
 */
const origin = 'http://localhost:3000'

test('the service badges of an Italian museum page are in Italian', async ({ page, request }) => {
  test.setTimeout(180_000)
  const found = await request.get(
    `${origin}/api/museums?where[name][equals]=Pinacoteca Nazionale di Bologna&depth=0&limit=1`,
  )
  const museumId = ((await found.json()) as { docs: { id: string }[] }).docs[0]?.id
  expect(museumId, 'the Pinacoteca (pnpm seed)').toBeTruthy()
  await page.goto(`${origin}/it/museum/${museumId}`, { timeout: 120_000 })
  await expect(page.getByRole('img', { name: 'Bagni' })).toBeVisible({ timeout: 60_000 })
  await expect(page.getByRole('img', { name: 'Punto informazioni' })).toBeVisible()
  await expect(page.getByRole('img', { name: 'Toilets' })).toHaveCount(0)
})
