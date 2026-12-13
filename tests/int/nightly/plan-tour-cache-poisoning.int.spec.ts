import { createHash } from 'node:crypto'
import { afterAll, describe, expect, it } from 'vitest'
import { call, Sandbox } from './helpers'

/**
 * Nightly QA 2026-12-03, flow 5 (`/api/plan-tour` cache of the previous plan).
 *
 * `/api/plan-tour` reuses "the newest public tour whose `generation.requestKey`
 * equals the hash of the visitor's answers" (src/app/api/plan-tour/route.ts,
 * step 2). The key is a plain SHA-256 of the normalized answers and the museum
 * id, so anybody can compute it. `Tours.generation` (src/collections/Tours.ts)
 * only has `access: { update: isSuperAdmin }`: Payload's field `update` access
 * does not apply on CREATE, so a plain signed-in user can POST a tour of
 * their own with `generation.requestKey` set to the key of ANOTHER visitor's
 * future request. That visitor's "Plan my visit" then returns the attacker's
 * tour (their title and description, shown in the preview and started from
 * there) instead of a planned one, for every visitor with the same answers,
 * until the tour is removed. The attacker only needs the stops to be
 * candidates (free, public contents of that museum).
 *
 * Correct behaviour: `generation` is server-set metadata ("Set only on tours
 * planned from the visitor's form"): a user-created tour must not be able to
 * set it, so a planner request never returns someone else's hand-made tour.
 */
const sandbox = new Sandbox()
const planned: string[] = []
afterAll(async () => {
  const token = await sandbox.admin()
  for (const id of planned) await call('DELETE', `/api/tours/${id}`, { token })
  await sandbox.cleanup()
})

const fresh = () => Math.random().toString(36).slice(2, 8)

// Same normalization as `planRequestKey` (src/features/plan-visit/lib/tour-plan.ts, plannerVersion 2).
const keyOf = (museumId: string, request: Record<string, unknown> & { interests: string }) =>
  createHash('sha256')
    .update(
      JSON.stringify({
        plannerVersion: 2,
        museumId,
        minutes: request.minutes,
        returning: request.returning,
        adults: request.adults,
        childrenAges: request.childrenAges,
        interests: request.interests.trim().toLowerCase().replace(/\s+/g, ' '),
        lng: request.lng,
      }),
    )
    .digest('hex')

describe('plan-tour reuse of a previous plan', () => {
  it('never returns a tour a user made by hand', async () => {
    const [attacker, victim] = await Promise.all([sandbox.user('poison'), sandbox.user('victim')])
    const request = (museumId: string, interests: string) => ({
      museumId,
      minutes: 120,
      returning: false,
      adults: 1,
      childrenAges: [] as number[],
      interests,
      lng: 'en',
    })
    const plan = (body: unknown, token?: string) =>
      call('POST', '/api/plan-tour', {
        body,
        token,
        headers: {
          'x-forwarded-for': `10.12.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250)}`,
        },
      })

    // A museum the planner can plan for, and one of its stops for the fake tour.
    const museums = (await call('GET', '/api/museums?limit=50&depth=0')).json.docs as {
      id: string
    }[]
    let museumId = ''
    let stop = ''
    for (const museum of museums) {
      const res = await plan(request(museum.id, `qa-probe ${fresh()}`))
      if (res.status === 200 && res.json.stops?.length) {
        planned.push(res.json.id)
        museumId = museum.id
        stop = res.json.stops[0].id
        break
      }
    }
    expect(stop).toBeTruthy()

    // The victim's future request (a fresh phrase, so the cache is cold).
    const target = request(museumId, `qa-poison ${fresh()}`)
    const fake = await call('POST', '/api/tours', {
      token: attacker.token,
      body: {
        title: 'QA FAKE PLAN',
        description: 'planted by a user',
        museum: museumId,
        contents: [stop],
        generation: { generated: true, requestKey: keyOf(museumId, target) },
      },
    })
    if (fake.status === 201) sandbox.track('tours', fake.json.doc.id)

    const res = await plan(target, victim.token)
    expect(res.status).toBe(200)
    planned.push(res.json.id)
    expect(res.json.title).not.toBe('QA FAKE PLAN')
    expect(res.json.id).not.toBe(fake.json.doc?.id)
  })
})
