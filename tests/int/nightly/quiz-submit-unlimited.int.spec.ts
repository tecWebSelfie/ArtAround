import { readFileSync } from 'node:fs'
import { afterAll, describe, expect, it } from 'vitest'
import { BASE, call, Sandbox } from './helpers'

/**
 * Nightly QA 2026-11-30, group tours (C5): `submitQuizAttempt` (the quiz's
 * Server Function, a public POST for anonymous visitors, also what every group
 * guest calls) stores one `quizAttempts` row per call and has no rate limit,
 * unlike `/api/rooms` (10/min) and `/api/rooms/token` (30/min). Flow: one
 * anonymous client fires 120 submits at once for the seeded tour.
 *
 * Expected behavior: a burst from one address is throttled (the tour's public
 * quiz statistics, and the table, can't be flooded by a script).
 * Actual: all 120 are stored, each with its own token.
 */
const sandbox = new Sandbox()
const tokens: string[] = []
afterAll(async () => {
  const admin = await sandbox.admin()
  for (const token of tokens) {
    const found = await call('GET', `/api/quizAttempts?where[token][equals]=${token}&depth=0`, {
      token: admin,
    })
    for (const doc of found.json.docs ?? []) {
      await call('DELETE', `/api/quizAttempts/${doc.id}`, { token: admin })
    }
  }
  await sandbox.cleanup()
})

const manifest = JSON.parse(
  readFileSync('.next/server/server-reference-manifest.json', 'utf8'),
) as { node: Record<string, { exportedName: string; filename: string }> }
const submitId = Object.entries(manifest.node).find(
  ([, entry]) =>
    entry.exportedName === 'submitQuizAttempt' && entry.filename.includes('/quiz/actions'),
)![0]

describe('submitQuizAttempt', () => {
  it('throttles a burst of anonymous submits from one address', async () => {
    const fixture = JSON.parse(readFileSync('.e2e-fixtures/tour-navigation-fixture.json', 'utf8'))
    const tourId = fixture.tourId as string
    const ip = `10.86.${Math.floor(Math.random() * 250)}.9`
    const replies = await Promise.all(
      Array.from({ length: 120 }, () =>
        fetch(`${BASE}/en/tour/${tourId}/quiz`, {
          method: 'POST',
          headers: {
            'Next-Action': submitId,
            'content-type': 'text/plain;charset=UTF-8',
            accept: 'text/x-component',
            'x-forwarded-for': ip,
          },
          body: JSON.stringify([{ tourId, lng: 'en', stepsCompleted: 0, choices: {} }]),
        }).then((res) => res.text()),
      ),
    )
    for (const text of replies) {
      const token = /"token":"([^"]+)"/.exec(text)?.[1]
      if (token) tokens.push(token)
    }
    expect(tokens.length).toBeLessThan(60)
  }, 60_000)
})
