import { expect, test } from '@playwright/test'
import type { Room } from 'livekit-client'
import { requireLiveKit } from '../../helpers/livekit'
import { requireTourFixture } from '../../helpers/tour-fixture'

/**
 * Nightly QA 2026-11-30, group tours (C2): the host's quiz board
 * (`GroupQuizBoard`) prints each guest's `quizAnswered` attribute raw
 * (`Number(attributes.quizAnswered ?? 0)`), and a guest sets its own
 * attributes freely (`canUpdateOwnMetadata`). Flow: host opens a group and
 * goes to the quiz board; a guest with a plain LiveKit client sets
 * `quizAnswered` to 'x', '-1' and '1e9' (the quiz has 2 questions).
 *
 * Expected behavior: the board shows a believable count ("0 of 2 answered" at
 * worst: clamped to 0..total), never "NaN of 2", "-1 of 2" or
 * "1000000000 of 2" in the teacher's list.
 * Actual: the three raw values are rendered.
 */
test.setTimeout(240_000)
const UMD = 'node_modules/livekit-client/dist/livekit-client.umd.js'

/** The guest page's globals: the injected UMD script and the room the test joins. */
type GuestWindow = { LivekitClient: { Room: new () => Room }; room: Room }

test('the host board clamps a guest’s quiz progress', async ({ browser }) => {
  await requireLiveKit()
  const fx = requireTourFixture()
  const origin = new URL(fx.url).origin
  const ip = { 'x-forwarded-for': `10.84.${Math.floor(Math.random() * 250)}.${Date.now() % 250}` }
  const host = await browser.newPage({ viewport: { width: 390, height: 844 } })
  const guest = await browser.newContext({ extraHTTPHeaders: ip }).then((c) => c.newPage())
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

    await guest.goto(`${origin}/api/rooms/${code}`)
    await guest.addScriptTag({ path: UMD })
    await guest.evaluate(async (roomCode) => {
      const response = await fetch('/api/rooms/token', {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'X-Guest-Id': 'nightly-board-guest' },
        body: JSON.stringify({ room_name: roomCode, participant_name: 'Mallory' }),
      })
      const { server_url, participant_token } = await response.json()
      const room = new (window as unknown as GuestWindow).LivekitClient.Room()
      await room.connect(server_url, participant_token)
      ;(window as unknown as GuestWindow).room = room
    }, code)

    await host.getByRole('button', { name: 'Start the tour' }).click()
    await expect(host).toHaveURL(/\/navigation\/tour\/[^/]+\/0/, { timeout: 90_000 })
    await host.goto(`${origin}/en/tour/${fx.tourId}/quiz?from=2`, { waitUntil: 'domcontentloaded' })
    await expect(host.getByRole('heading', { name: 'Your group is taking the quiz' })).toBeVisible({
      timeout: 60_000,
    })

    for (const value of ['x', '-1', '1e9']) {
      await guest.evaluate(
        (answered) =>
          (window as unknown as GuestWindow).room.localParticipant.setAttributes({
            quizAnswered: answered,
          }),
        value,
      )
      await expect(host.getByText('Mallory')).toBeVisible()
      await host.waitForTimeout(1_500)
      const board = await host.locator('main').innerText()
      expect(board, `quizAnswered=${value}`).not.toMatch(/NaN|-1 of|1000000000/)
    }
  } finally {
    await guest.evaluate(() => 0).catch(() => {})
    await fetch(`${origin}/api/rooms/${code}`, {
      method: 'DELETE',
      headers: { ...ip, 'X-Host-Key': 'x' },
    }).catch(() => {})
  }
})
