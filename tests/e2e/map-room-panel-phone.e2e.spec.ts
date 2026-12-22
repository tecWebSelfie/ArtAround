import { devices, expect, test } from '@playwright/test'

/**
 * On a phone Pascal gives its inspectors no background or place of their own,
 * because it shows them in a bottom sheet; the room's skips the sheet, so it
 * lay see-through over the whole map, under the toolbars and with no way out
 * (`RoomPanelClose`, the `.map-editor` rules in globals.css).
 */
const { defaultBrowserType: _, ...phone } = devices['Pixel 7']
test.use({ ...phone, deviceScaleFactor: 1 })

test('a room opens in a readable sheet on a phone, and closes', async ({ page }) => {
  test.setTimeout(180_000)
  const login = await page.request.post('http://localhost:3000/api/users/login', {
    data: {
      username: process.env.E2E_USERNAME ?? 'dev',
      password: process.env.E2E_PASSWORD ?? 'test',
    },
  })
  expect(login.status()).toBe(200)
  const response = await page.request.get(
    'http://localhost:3000/api/museums?where[name][equals]=Museo%20Civico%20di%20Esempio&limit=1',
  )
  const { docs } = (await response.json()) as { docs: { id: string }[] }
  // Never write to the actual museum.
  await page.route('**/api/museums/*', (route) =>
    route.request().method() === 'PATCH'
      ? route.fulfill({ json: { doc: { id: docs[0]?.id } } })
      : route.continue(),
  )
  await page.goto(`http://localhost:3000/it/museum/${docs[0]?.id}/edit/mapeditor`, {
    waitUntil: 'domcontentloaded',
    timeout: 120_000,
  })
  const toolbar = page.getByRole('group', { name: 'Strumenti di creazione del museo' })
  await expect(toolbar).toBeVisible({ timeout: 90_000 })
  // The catalog's sheet covers half the map: its own tab folds it, once the
  // editor has measured the screen.
  const map = page.locator('canvas').first()
  const mapHeight = async () => (await map.boundingBox())?.height ?? 0
  await expect(async () => {
    if ((await mapHeight()) < 600)
      await page.getByRole('button', { name: 'Oggetti', exact: true }).dispatchEvent('click')
    await expect.poll(mapHeight, { timeout: 2_000 }).toBeGreaterThan(600)
  }).toPass({ timeout: 60_000 })

  // Where the rooms are drawn depends on the camera: try until one is hit. A
  // click, because Playwright's instant tap isn't taken as one by the canvas.
  const room = page.locator('[data-room-panel]')
  await expect(async () => {
    for (const y of [430, 370, 490, 550])
      for (const x of [206, 150, 260]) {
        await page.mouse.click(x, y)
        await page.waitForTimeout(700)
        if (await room.count()) return
      }
    expect(await room.count()).toBe(1)
  }).toPass({ timeout: 60_000 })

  const sheet = page.locator('[data-editor-inspector]')
  // Over the lower part of the map, whose upper part stays in view...
  const box = await sheet.boundingBox()
  expect(box?.y).toBeGreaterThan(250)
  // ...opaque, and above the toolbars and the action bar.
  await expect(sheet).not.toHaveCSS('background-color', 'rgba(0, 0, 0, 0)')
  const covered = await sheet.evaluate((element) => {
    const { left, right, top, bottom } = element.getBoundingClientRect()
    return [left + 30, (left + right) / 2, right - 30].flatMap((x) =>
      [top + 90, (top + bottom) / 2, bottom - 20].filter(
        (y) => !element.contains(document.elementFromPoint(x, y)),
      ),
    )
  })
  expect(covered).toEqual([])

  await page.getByRole('button', { name: 'Chiudi la stanza' }).tap()
  await expect(sheet).toHaveCount(0)
})
