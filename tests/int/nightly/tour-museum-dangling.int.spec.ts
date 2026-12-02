import { afterAll, describe, expect, it } from 'vitest'
import { call, Sandbox } from './helpers'

/**
 * Nightly QA 2026-12-02 (area A6): `tours.museum` is `required` but never
 * checked for existence. A tour author can create a tour on, or PATCH their
 * tour to, a museum id that does not exist or that was deleted (200/201),
 * which leaves a tour pointing at nothing: `deleteToursOfDeletedMuseum`
 * (Museums.ts) exists precisely so that never happens, and the tour is never
 * cleaned up. A malformed id answers a bare 500 (BSONError) instead of 400.
 * Correct behaviour: 4xx for all three, the tour keeps its museum.
 */
const sandbox = new Sandbox()
const museums: string[] = []
afterAll(async () => {
  const token = await sandbox.admin()
  for (const id of museums) await call('DELETE', `/api/museums/${id}`, { token })
  await sandbox.cleanup()
})
const fresh = () => Math.random().toString(36).slice(2, 9)

describe('moving a tour to another museum', () => {
  it('refuses a museum that does not exist or was deleted', async () => {
    const [author, other, { museum, object }] = await Promise.all([
      sandbox.user('auth'),
      sandbox.user('own'),
      sandbox.anchors(),
    ])
    const contents = [
      (await sandbox.content(author, object)).id,
      (await sandbox.content(author, object)).id,
    ]
    const tour = await sandbox.tour(author, museum, contents)
    expect(tour.status).toBe(201)
    const id = tour.json.doc.id as string

    const created = await call('POST', '/api/museums', {
      token: other.token,
      body: {
        name: `qa1202-${fresh()}`,
        shortDescription: 'qa',
        ticketInfo: { label: 'Tickets' },
        location: { address: 'Via QA 1', city: 'Bologna', latlng: [11.34, 44.49] },
      },
    })
    const dead = created.json.doc.id as string
    museums.push(dead)
    expect((await call('DELETE', `/api/museums/${dead}`, { token: other.token })).status).toBe(200)

    const patch = (value: string) =>
      call('PATCH', `/api/tours/${id}`, { token: author.token, body: { museum: value } })
    const statuses = {
      nonexistent: (await patch('6b0f9a000000000000000000')).status,
      deleted: (await patch(dead)).status,
      malformed: (await patch('notanid')).status,
    }
    expect(statuses).toEqual({ nonexistent: 400, deleted: 400, malformed: 400 })
    const after = await call('GET', `/api/tours/${id}?depth=0`)
    expect(after.json.museum).toBe(museum)
  })
})
