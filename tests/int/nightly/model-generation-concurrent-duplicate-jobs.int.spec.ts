import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { call, Sandbox, type Account } from './helpers'

/**
 * Nightly QA 2026-12-09 (area D, flow 2): the "one model job at a time" rule
 * of `POST /api/objects/:id/generate-model` is check-then-act.
 *
 * `pendingJob` looks for the user's job of the object (same `requestId`, or
 * any job still running) and only then calls `payload.jobs.queue`
 * (src/endpoints/objectModelGeneration.ts), with nothing serialising the two
 * steps. Requests that arrive together all see "no job yet" and each queue
 * their own: five parallel `start`s with the SAME requestId (a double click, a
 * retrying client) answer 202 with several different job ids, and so do
 * parallel ones with different requestIds. For a Mint generation (the owner's
 * normal `start`) every duplicate is a separate paid generation; the flat-work
 * job used here is free and mocks nothing, so the spec never reaches Mint.
 *
 * Correct behaviour: every concurrent request for the same user, object and
 * requestId gets the same job (one id).
 */
const sandbox = new Sandbox()
const museums: string[] = []
let owner: Account
beforeAll(async () => {
  owner = await sandbox.user('owner')
  const res = await call('POST', '/api/museums', {
    token: owner.token,
    body: {
      name: `qa-${Math.random().toString(36).slice(2, 8)}`,
      shortDescription: 'qa',
      ticketInfo: { label: 'Tickets' },
      location: { address: 'Via QA 1', city: 'Bologna', latlng: [11.34, 44.49] },
    },
  })
  if (res.status !== 201) throw new Error(`museum create failed: ${res.status}`)
  museums.push(res.json.doc.id)
})
afterAll(async () => {
  const token = await sandbox.admin()
  for (const id of museums) await call('DELETE', `/api/museums/${id}`, { token })
  await sandbox.cleanup()
})

describe('parallel generate-model requests', () => {
  it('share one job when they carry the same requestId', async () => {
    // A flat-marked object without a model takes the free `flatArtworkModel` path.
    const object = await call('POST', '/api/objects/create-for-model', {
      token: owner.token,
      body: { name: 'qa parallel', flatWork: { surface: 'framed', height: 50, width: 40 } },
    })
    expect(object.status).toBe(201)
    const requestId = crypto.randomUUID()
    const replies = await Promise.all(
      Array.from({ length: 6 }, () =>
        call('POST', `/api/objects/${object.json.id}/generate-model`, {
          token: owner.token,
          body: { action: 'start', requestId },
        }),
      ),
    )
    expect(replies.map((reply) => reply.status)).toEqual(Array(6).fill(202))
    expect(new Set(replies.map((reply) => reply.json.id)).size).toBe(1)
  })
})
