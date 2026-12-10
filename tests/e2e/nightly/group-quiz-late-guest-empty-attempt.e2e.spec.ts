import { expect as baseExpect, test, type Page } from '@playwright/test'
import { RoomServiceClient } from 'livekit-server-sdk'
import { requireLiveKit } from '../../helpers/livekit'
import { prepareSoftwareWebGL } from '../../helpers/software-webgl'
import { requireTourFixture } from '../../helpers/tour-fixture'

/**
 * Nightly QA 2026-12-08, group tours (C3): a guest who joins AFTER the host
 * ended the group quiz, and so never saw a question, still gets an attempt
 * recorded. `useGroupQuizGuest` (src/app/[lng]/(frontend)/tour/[id]/quiz/
 * group-quiz.ts) submits as soon as `host.quiz === 'ended'`, whatever the
 * guest answered; the late guest is moved to the quiz page by following the
 * host, the effect fires and `submitQuizAttempt` stores a 0-of-N attempt with
 * every answer 'unanswered'. docs/tour-quiz.md: "every attempt counts,
 * anonymous included" in the statistics (`getQuizStats`), so each late
 * joiner (or guest who never opened the quiz) lowers the tour's "better than
 * X%" comparison and the per-question success rates with a score nobody
 * earned.
 *
 * Expected: ending the quiz hands in what guests ANSWERED (docs/group-tours.md:
 * "unfinished guests hand in what they answered"); a guest with no answer at
 * all records nothing.
 * Actual: one all-'unanswered' attempt per such guest (+1 for the late guest).
 *
 * Fixed (2026-12-10, maintainer's choice): such a guest hands in nothing and
 * sees "The quiz is over"; the host's board counts it as finished.
 */
const expect = baseExpect.configure({ timeout: 60_000 })
test.setTimeout(300_000)

test('a late guest of an ended quiz does not record an empty attempt', async ({ browser }) => {
  await requireLiveKit()
  const fx = requireTourFixture()
  const origin = new URL(fx.url).origin
  const at = (path: string) => `${origin}${path}`
  const newPage = async () => {
    const ip = { 'x-forwarded-for': `10.98.${Date.now() % 250}.${Math.floor(Math.random() * 250)}` }
    const ctx = await browser.newContext({
      viewport: { width: 390, height: 844 },
      extraHTTPHeaders: ip,
    })
    const page = await ctx.newPage()
    await prepareSoftwareWebGL(page)
    return page
  }
  const attempts = async (page: Page) => {
    const login = await page.request.post(at('/api/users/login'), {
      data: { email: 'dev@payloadcms.com', password: 'test' },
    })
    const token = (await login.json()).token as string
    const res = await page.request.get(
      at(`/api/quizAttempts?limit=200&depth=0&where[tour][equals]=${fx.tourId}`),
      { headers: { Authorization: `JWT ${token}` } },
    )
    const docs = ((await res.json()).docs ?? []) as { id: string }[]
    return { token, ids: docs.map((doc) => doc.id) }
  }

  const host = await newPage()
  const guest = await newPage()
  const late = await newPage()
  let code = ''
  let baseline: string[] = []
  let token = ''
  try {
    ;({ ids: baseline, token } = await attempts(host))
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

    const joinAs = async (page: Page, name: string) => {
      await page.goto(at(`/en/room/${code}`), { waitUntil: 'domcontentloaded' })
      await page.getByRole('textbox', { name: 'Your name' }).fill(name)
      await page.getByRole('button', { name: 'Join the group' }).click()
    }
    await joinAs(guest, 'Marco')
    await expect(host.getByText('2 in the group')).toBeVisible()
    await host.getByRole('button', { name: 'Start the tour' }).click()
    await expect(guest).toHaveURL(/\/navigation\/tour\/[^/]+\/0/)
    await host.goto(at(`/en/tour/${fx.tourId}/quiz?from=2`), { waitUntil: 'domcontentloaded' })
    await expect(guest).toHaveURL(/\/quiz/)
    await expect(host.getByRole('heading', { name: 'Your group is taking the quiz' })).toBeVisible()
    await host.getByRole('button', { name: 'End the quiz' }).click()
    await host.getByRole('dialog').getByRole('button', { name: 'End the quiz' }).click()
    // The on-time guest answered nothing either: no attempt, the quiz is over.
    await expect(guest.getByRole('heading', { name: 'The quiz is over' })).toBeVisible()
    await expect(host.getByText('1 of 1 finished')).toBeVisible()
    const before = (await attempts(host)).ids.length
    expect(before, 'a guest with no answer must not record an attempt').toBe(baseline.length)

    // Only now does the late guest arrive: it never saw a question.
    await joinAs(late, 'Late')
    await expect(late).toHaveURL(/\/quiz/)
    await late.waitForTimeout(8_000)
    const after = (await attempts(host)).ids.length
    expect(after, 'a guest with no answer must not record an attempt').toBe(before)
  } finally {
    const { ids } = await attempts(host).catch(() => ({ ids: [] as string[] }))
    for (const id of ids.filter((attempt) => !baseline.includes(attempt))) {
      await host.request
        .delete(at(`/api/quizAttempts/${id}`), { headers: { Authorization: `JWT ${token}` } })
        .catch(() => {})
    }
    await Promise.all(
      host
        .context()
        .browser()!
        .contexts()
        .map((c) => c.close().catch(() => {})),
    )
    if (code) {
      await new RoomServiceClient('http://localhost:7880', 'devkey', 'secret')
        .deleteRoom(code)
        .catch(() => {})
    }
  }
})
