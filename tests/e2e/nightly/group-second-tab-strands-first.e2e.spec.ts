import { expect, test } from '@playwright/test'
import { RoomServiceClient } from 'livekit-server-sdk'
import { requireLiveKit } from '../../helpers/livekit'
import { requireTourFixture } from '../../helpers/tour-fixture'

/**
 * Nightly QA 2026-12-04, group tours (C2): the same device opens its group a
 * second time (second tab of the same browser: same localStorage `aa-group`,
 * hence the same host key / `aa-guest-id` and the same LiveKit identity).
 * LiveKit keeps the newest connection and disconnects the older one with
 * DUPLICATE_IDENTITY. `GroupConnection` only reacts to ROOM_DELETED on
 * `RoomEvent.Disconnected` (src/features/group-tours/components/GroupConnection.tsx, the
 * `onDisconnected` listener) and its connect effect ran once, so the first
 * tab is never reconnected and never told: its group panel says "Connecting
 * to the group" forever, while "Start the tour" and every other host control
 * still work locally and publish nothing (the room's host attributes stay
 * empty, the guests never move).
 *
 * Expected: the stranded tab either reconnects or states plainly that the
 * group is open elsewhere (not an endless "Connecting to the group").
 * Actual: "Connecting to the group" for as long as the tab stays open.
 */
test.setTimeout(240_000)

test('a second tab of the same host does not leave the first one "connecting" forever', async ({
  browser,
}) => {
  await requireLiveKit()
  const fx = requireTourFixture()
  const origin = new URL(fx.url).origin
  const ip = { 'x-forwarded-for': `10.96.${Date.now() % 250}.${Math.floor(Math.random() * 250)}` }
  const ctx = await browser.newContext({
    viewport: { width: 390, height: 844 },
    extraHTTPHeaders: ip,
  })
  const host = await ctx.newPage()
  let code = ''
  try {
    await host.goto(`${origin}/en/museum/${fx.museumId}/navigation/tour/${fx.tourId}`, {
      waitUntil: 'domcontentloaded',
    })
    const nameField = host.getByRole('textbox', { name: 'Your name' })
    await expect(async () => {
      if (!(await nameField.isVisible())) {
        await host.getByRole('button', { name: 'Lead the group' }).click({ timeout: 1_500 })
      }
      await expect(nameField).toBeVisible({ timeout: 1_500 })
    }).toPass({ timeout: 90_000 })
    await nameField.fill('Anna')
    await expect(async () => {
      if (/\/en\/room\/[A-Z2-9]{6}$/.test(host.url())) return
      await host.getByRole('button', { name: 'Open the group' }).click({ timeout: 2_000 })
      await expect(host).toHaveURL(/\/en\/room\/[A-Z2-9]{6}$/, { timeout: 5_000 })
    }).toPass({ timeout: 90_000, intervals: [1_000, 3_000] })
    code = host.url().split('/').pop()!
    await expect(host.getByText('1 in the group')).toBeVisible({ timeout: 60_000 })

    // The same browser opens the room link again: the newest connection wins.
    const second = await ctx.newPage()
    await second.goto(host.url(), { waitUntil: 'domcontentloaded' })
    await expect(second.getByText('1 in the group')).toBeVisible({ timeout: 60_000 })

    await expect(host.locator('main')).not.toContainText('Connecting to the group', {
      timeout: 30_000,
    })
  } finally {
    await ctx.close().catch(() => {})
    if (code) {
      // The host key lives in the browser context: close the room with the local dev keys.
      await new RoomServiceClient('http://localhost:7880', 'devkey', 'secret')
        .deleteRoom(code)
        .catch(() => {})
    }
  }
})
