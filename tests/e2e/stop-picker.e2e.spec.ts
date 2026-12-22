import { expect, test } from '@playwright/test'
import { requireTourFixture } from '../helpers/tour-fixture'

const origin = 'http://localhost:3000'

test.beforeEach(async ({ page }) => {
  const login = await page.request.post(`${origin}/api/users/login`, {
    data: { username: 'dev', password: 'test' },
  })
  expect(login.status()).toBe(200)
})

/**
 * Adding stops from the tour editor: the quick field carries its text to the
 * full contents search, which finds the same contents (title or artwork, as
 * the field does; it used to look at titles only) and adds several at once.
 */
test('several stops found by artwork join the tour in one trip', async ({ page }) => {
  const { museumId } = requireTourFixture()
  test.setTimeout(180_000)
  const editorUrl = `${origin}/en/tour/new?museum=${museumId}`
  await page.goto(editorUrl, { timeout: 120_000 })
  await page.getByLabel('Title').fill('Two at once')

  // "Object" is in the fixture works' names, in no content's title.
  await page.getByRole('combobox', { name: 'Add a stop' }).fill('Object')
  await page.getByRole('option', { name: 'Search “Object” in all contents' }).click()
  await expect(page).toHaveURL(/\/en\/search\/contents\?.*q=Object/, { timeout: 120_000 })

  // Mantine hides the input behind its label: tick it by keyboard.
  const stops = page.getByRole('checkbox', { name: /^Add to tour: / })
  await stops.nth(0).press('Space')
  await stops.nth(1).press('Space')
  // The selection outlives a reload.
  await page.reload({ timeout: 60_000 })
  await page.getByRole('link', { name: 'Add 2 stops' }).click()

  await expect(page).toHaveURL(editorUrl, { timeout: 60_000 })
  await expect(page.getByLabel('Title')).toHaveValue('Two at once')
  await expect(page.getByRole('button', { name: /^Move .+ up$/ })).toHaveCount(2)
})

/**
 * The open list once ran past the end of the page and made it taller. Scrolling
 * the field out of view then hid the list, which shortened the page, which
 * scrolled the field back and showed the list again, dozens of times.
 */
test('scrolling with the list open never makes it flicker', async ({ page }) => {
  test.setTimeout(180_000)
  // The seeded museum with the most works: a short list never overflowed.
  const { docs } = (await (
    await page.request.get(`${origin}/api/museums?depth=0&limit=100&select[objects]=true`)
  ).json()) as { docs: { id: string; objects?: string[] }[] }
  const works = (museum: { objects?: string[] }) => museum.objects?.length ?? 0
  const museumId = docs.sort((a, b) => works(b) - works(a))[0]!.id
  await page.setViewportSize({ width: 1280, height: 600 })
  await page.goto(`${origin}/en/tour/new?museum=${museumId}`, { timeout: 120_000 })
  const field = page.getByRole('combobox', { name: 'Add a stop' })
  await field.evaluate((input) =>
    window.scrollTo(0, input.getBoundingClientRect().top + window.scrollY - 90),
  )
  await field.click()
  const pageHeight = () => page.evaluate(() => document.documentElement.scrollHeight)
  await expect(page.getByRole('option').first()).toBeVisible()
  const open = await pageHeight()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('option').first()).toBeHidden()
  // The cause, checked directly: an open list leaves the page as tall as it was.
  expect(open).toBe(await pageHeight())
})

/** The cover's "Remove image" sat above the site header as the page scrolled. */
test('the cover button scrolls under the site header', async ({ page }) => {
  const { museumId } = requireTourFixture()
  test.setTimeout(180_000)
  await page.setViewportSize({ width: 1280, height: 600 })
  await page.goto(`${origin}/en/tour/new?museum=${museumId}`, { timeout: 120_000 })
  await page.locator('input[type="file"]').setInputFiles({
    name: 'cover.png',
    mimeType: 'image/png',
    buffer: Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
      'base64',
    ),
  })
  const button = page.getByRole('button', { name: 'Remove image' })
  await expect(button).toBeVisible()
  // Bring the button to the header's middle, then ask what is painted there.
  const onTop = await button.evaluate((element) => {
    const header = document.querySelector('header')!.getBoundingClientRect()
    const box = element.getBoundingClientRect()
    window.scrollBy(0, box.top + box.height / 2 - (header.top + header.height / 2))
    const moved = element.getBoundingClientRect()
    const hit = document.elementFromPoint(
      moved.left + moved.width / 2,
      moved.top + moved.height / 2,
    )
    return hit?.closest('header') ? 'header' : (hit?.textContent ?? null)
  })
  expect(onTop).toBe('header')
})
