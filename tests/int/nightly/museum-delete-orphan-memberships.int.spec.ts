import { afterAll, describe, expect, it } from 'vitest'
import { call, Sandbox } from './helpers'

/**
 * Nightly QA 2026-12-02 (area A4): deleting a museum leaves its
 * `user-museum-memberships` behind. `Museums.afterDelete` removes the museum's
 * tours (`deleteToursOfDeletedMuseum`) but not its staff rows, so:
 * - the curator keeps `highestStatus: "curator"` and a "Curator" badge on
 *   `/user/<id>` for a museum that no longer exists;
 * - `anyMuseumStaff` (create access of objects and subjects) still passes for
 *   a curator/director of the ghost museum;
 * - `GET /api/user-museum-memberships?where[museum]=<deleted>` still lists the
 *   rows, including the director seat.
 * Correct behaviour: the museum's memberships are deleted with it.
 */
const sandbox = new Sandbox()
afterAll(async () => {
  const token = await sandbox.admin()
  for (const id of museums) await call('DELETE', `/api/museums/${id}`, { token })
  for (const id of rows) await call('DELETE', `/api/user-museum-memberships/${id}`, { token })
  await sandbox.cleanup()
})
const museums: string[] = []
const rows: string[] = []
const fresh = () => Math.random().toString(36).slice(2, 9)

describe('deleting a museum', () => {
  it('removes its memberships and the staff status they gave', async () => {
    const [director, curator] = await Promise.all([sandbox.user('dir'), sandbox.user('cur')])
    const created = await call('POST', '/api/museums', {
      token: director.token,
      body: {
        name: `qa1202-${fresh()}`,
        shortDescription: 'qa',
        ticketInfo: { label: 'Tickets' },
        location: { address: 'Via QA 1', city: 'Bologna', latlng: [11.34, 44.49] },
      },
    })
    expect(created.status).toBe(201)
    const museum = created.json.doc.id as string
    museums.push(museum)
    const grant = await call('POST', '/api/user-museum-memberships', {
      token: director.token,
      body: { user: curator.id, museum, role: 'curator' },
    })
    expect(grant.status).toBe(201)
    rows.push(grant.json.doc.id)

    const deleted = await call('DELETE', `/api/museums/${museum}`, { token: director.token })
    expect(deleted.status).toBe(200)

    const left = await call(
      'GET',
      `/api/user-museum-memberships?where[museum][equals]=${museum}&depth=0`,
    )
    expect(left.json.totalDocs).toBe(0)
    const profile = await call('GET', `/api/users/${curator.id}?depth=0`)
    expect(profile.json.highestStatus).not.toBe('curator')
  })
})
