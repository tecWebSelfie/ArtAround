import { afterAll, describe, expect, it } from 'vitest'
import { optionKey } from '@/features/quiz/lib/quiz-core'
import { BASE, call, Sandbox } from './helpers'

/**
 * Nightly QA 2026-11-29, flow B1 (area B: tour quiz end to end).
 *
 * `quizAttempts` (src/collections/QuizAttempts.ts) has no cleanup hooks:
 * deleting a tour leaves its attempts behind (rows pointing at a tour that
 * no longer exists, still counted nowhere and unreadable from any page), and
 * deleting a user leaves the attempts they took pointing at the deleted
 * account (`user` keeps a dangling ID). `Tours.afterDelete` removes the tour's
 * questions (`deleteQuestionsOfDeletedTour`) but not its attempts.
 * Expected: attempts go with their tour, and an account's attempts go (or
 * are anonymised: `user` emptied) with the account.
 */
const sandbox = new Sandbox()
const leftovers: string[] = []
afterAll(async () => {
  const admin = await sandbox.admin()
  for (const id of leftovers) await call('DELETE', `/api/quizAttempts/${id}`, { token: admin })
  await sandbox.cleanup()
})

const secret = () => process.env.PAYLOAD_SECRET ?? ''

/** The id of `submitQuizAttempt`, read from the client chunks of a quiz page. */
async function submitActionId(tourId: string) {
  const html = await (await fetch(`${BASE}/en/tour/${tourId}/quiz`)).text()
  const chunks = [...new Set(html.match(/\/_next\/static\/[^"\\]+?\.js/g) ?? [])]
  for (const chunk of chunks) {
    const js = await (await fetch(BASE + chunk)).text()
    const id = js.match(/"(4[0-9a-f]{20,})",[^"]{0,80}?"submitQuizAttempt"/)?.[1]
    if (id) return id
  }
  throw new Error('submitQuizAttempt id not found in the page chunks')
}

async function setup(prefix: string) {
  const author = await sandbox.user(prefix)
  const { museum, object } = await sandbox.placedAnchors()
  const stops = [await sandbox.content(author, object), await sandbox.content(author, object)]
  const q = await call('POST', '/api/quizQuestions', {
    token: author.token,
    body: {
      prompt: 'ORPHANPROMPT',
      correctAnswer: 'RIGHT',
      wrongAnswers: [{ text: 'w1' }, { text: 'w2' }, { text: 'w3' }],
      explanation: 'ORPHANEXPL',
      difficulty: 'easy',
    },
  })
  expect(q.status).toBe(201)
  const questionId = q.json.doc.id as string
  const tour = await sandbox.tour(
    author,
    museum,
    stops.map((s) => s.id),
    { quiz: { questions: [questionId] } },
  )
  expect(tour.status).toBe(201)
  const tourId = tour.json.doc.id as string
  const id = await submitActionId(tourId)
  // Submit signed in, so the attempt carries the author as its `user`.
  const res = await fetch(`${BASE}/en/tour/${tourId}/quiz`, {
    method: 'POST',
    headers: {
      'next-action': id,
      'content-type': 'text/plain;charset=UTF-8',
      accept: 'text/x-component',
      cookie: `payload-token=${author.token}`,
    },
    body: JSON.stringify([
      {
        tourId,
        lng: 'en',
        stepsCompleted: 1,
        choices: { [questionId]: optionKey(secret(), questionId, 'correct') },
      },
    ]),
  })
  const token = (await res.text()).match(/"token":"([^"]+)"/)?.[1]
  expect(token).toBeTruthy()
  return { author, tourId, token: token as string }
}

const attemptsOf = async (where: string) => {
  const admin = await sandbox.admin()
  const res = await call('GET', `/api/quizAttempts?${where}&limit=0&depth=0`, { token: admin })
  const docs = res.json.docs as { id: string; user?: string | null }[]
  leftovers.push(...docs.map((d) => d.id))
  return docs
}

describe('quiz attempts and the deletion of their tour or user', () => {
  it('are removed with the tour', async () => {
    const { tourId, token } = await setup('orphtour')
    const admin = await sandbox.admin()
    expect(await attemptsOf(`where[token][equals]=${token}`)).toHaveLength(1)

    expect((await call('DELETE', `/api/tours/${tourId}`, { token: admin })).status).toBe(200)
    // The result page is already a 404 (control: the visitor-facing side is fine).
    expect((await fetch(`${BASE}/en/tour/${tourId}/quiz/result/${token}`)).status).toBe(404)

    expect(await attemptsOf(`where[tour][equals]=${tourId}`)).toHaveLength(0)
  })

  it('are removed or anonymised with the user who took them', async () => {
    const { author, token } = await setup('orphuser')
    const admin = await sandbox.admin()
    const before = await attemptsOf(`where[token][equals]=${token}`)
    expect(before).toHaveLength(1)
    expect(before[0]!.user).toBe(author.id)

    expect((await call('DELETE', `/api/users/${author.id}`, { token: admin })).status).toBe(200)

    const after = await attemptsOf(`where[token][equals]=${token}`)
    // Either the row is gone or it no longer names the deleted account.
    expect(after.filter((a) => a.user === author.id)).toHaveLength(0)
  })
})
