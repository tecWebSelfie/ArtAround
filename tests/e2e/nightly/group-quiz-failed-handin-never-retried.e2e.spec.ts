import { expect as baseExpect, test, type Page } from '@playwright/test'
import { RoomServiceClient } from 'livekit-server-sdk'
import { requireLiveKit } from '../../helpers/livekit'
import { prepareSoftwareWebGL } from '../../helpers/software-webgl'
import { requireTourFixture } from '../../helpers/tour-fixture'

/**
 * Nightly QA 2026-12-08, group tours (C3b): the host ends the quiz while one
 * guest's connection to the app server is down for a moment (a phone in a
 * museum hall). `useGroupQuizGuest` (src/app/[lng]/(frontend)/tour/[id]/quiz/
 * group-quiz.ts) sets `submitted.current = true` BEFORE calling `submit()`,
 * and only `finished()` (called on success) is meant to keep it; when the
 * Server Function call throws, `submit` shows a toast and the guard stays
 * set, so the `ended` effect never fires again, not even when the network
 * is back. The guest sits on question 1 of a quiz the host calls "over";
 * the host's board shows "0 of 1 finished" and "1 of 2 answered" for that
 * guest for as long as the guest does not find the last question's button by
 * themselves (the toast says "try again" but nothing says where).
 *
 * Expected: once the connection is back the guest's answers are handed in
 * (result page, host board "1 of 1 finished") without further action.
 * Actual: nothing happens; still on /quiz?q=1, board unchanged.
 */
const expect = baseExpect.configure({ timeout: 60_000 })
test.setTimeout(300_000)

test('a guest whose hand-in failed once is handed in when the network returns', async ({
  browser,
}) => {
  await requireLiveKit()
  const fx = requireTourFixture()
  const origin = new URL(fx.url).origin
  const at = (path: string) => `${origin}${path}`
  const newPage = async () => {
    const ip = { 'x-forwarded-for': `10.99.${Date.now() % 250}.${Math.floor(Math.random() * 250)}` }
    const ctx = await browser.newContext({
      viewport: { width: 390, height: 844 },
      extraHTTPHeaders: ip,
    })
    const page = await ctx.newPage()
    await prepareSoftwareWebGL(page)
    return page
  }
  const attemptIds = async (page: Page, token: string) => {
    const res = await page.request.get(
      at(`/api/quizAttempts?limit=200&depth=0&where[tour][equals]=${fx.tourId}`),
      { headers: { Authorization: `JWT ${token}` } },
    )
    return (((await res.json()).docs ?? []) as { id: string }[]).map((doc) => doc.id)
  }

  const host = await newPage()
  const guest = await newPage()
  let code = ''
  let token = ''
  let baseline: string[] = []
  try {
    const login = await host.request.post(at('/api/users/login'), {
      data: { email: 'dev@payloadcms.com', password: 'test' },
    })
    token = (await login.json()).token as string
    baseline = await attemptIds(host, token)

    await host.goto(at(`/en/museum/${fx.museumId}/navigation/tour/${fx.tourId}`), {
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

    await guest.goto(at(`/en/room/${code}`), { waitUntil: 'domcontentloaded' })
    await guest.getByRole('textbox', { name: 'Your name' }).fill('Marco')
    await guest.getByRole('button', { name: 'Join the group' }).click()
    await expect(host.getByText('2 in the group')).toBeVisible()
    await host.getByRole('button', { name: 'Start the tour' }).click()
    await expect(guest).toHaveURL(/\/navigation\/tour\/[^/]+\/0/)
    await host.goto(at(`/en/tour/${fx.tourId}/quiz?from=2`), { waitUntil: 'domcontentloaded' })
    await expect(guest).toHaveURL(/\/quiz/)
    await expect(async () => {
      if (!/q=1/.test(guest.url())) {
        await guest.getByRole('button', { name: /start/i }).first().click({ timeout: 1_000 })
      }
      await expect(guest).toHaveURL(/q=1/, { timeout: 2_000 })
    }).toPass()
    await guest.getByRole('group').getByRole('button').first().click()
    await expect(guest.getByText(/^(Correct!|Not quite\.)/)).toBeVisible()

    // The guest's Server Function calls (the hand-in) fail while the host ends the quiz.
    let offline = true
    await guest.route('**/*', (route) => {
      const request = route.request()
      if (offline && request.method() === 'POST' && request.headers()['next-action']) {
        return route.abort()
      }
      return route.continue()
    })
    await host.getByRole('button', { name: 'End the quiz' }).click()
    await host.getByRole('dialog').getByRole('button', { name: 'End the quiz' }).click()
    await expect(host.getByRole('heading', { name: 'The quiz is over' })).toBeVisible()
    await guest.waitForTimeout(4_000)
    offline = false

    // The connection is back: the guest's answers must reach the host without further action.
    await expect(guest).toHaveURL(/\/quiz\/result\//, { timeout: 30_000 })
  } finally {
    for (const id of (await attemptIds(host, token).catch(() => [])).filter(
      (attempt) => !baseline.includes(attempt),
    )) {
      await host.request
        .delete(at(`/api/quizAttempts/${id}`), { headers: { Authorization: `JWT ${token}` } })
        .catch(() => {})
    }
    await Promise.all(browser.contexts().map((c) => c.close().catch(() => {})))
    if (code) {
      await new RoomServiceClient('http://localhost:7880', 'devkey', 'secret')
        .deleteRoom(code)
        .catch(() => {})
    }
  }
})
