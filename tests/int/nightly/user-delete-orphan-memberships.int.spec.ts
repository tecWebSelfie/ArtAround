import { afterAll, describe, expect, it } from 'vitest'
import { call, Sandbox } from './helpers'

/**
 * Nightly QA 2026-12-10 (area A, F5 account lifecycle): deleting an account
 * leaves its `user-museum-memberships` behind. `Users` has `afterDelete` only
 * for the search index (`searchSyncAfterDelete`), so when the only director of
 * a museum deletes their own account (`DELETE /api/users/<self>` is allowed by
 * `selfOrSuperAdmin`):
 * - the director row still points at the deleted user id and keeps the
 *   director seat. `singleDirector` / `canManage` (src/collections/Users.ts)
 *   treat the seat as taken: the museum's curators can't be managed or
 *   promoted by anyone but a super admin, and the museum can't be deleted by
 *   its staff (`museumScoped(DIRECTOR)`), a live museum nobody runs;
 * - `GET /api/user-museum-memberships?where[museum]=<id>` lists a ghost user.
 * Correct behaviour: the account's memberships are deleted with it (as the
 * museum's are expected to be, see museum-delete-orphan-memberships).
 */
const sandbox = new Sandbox()
const museums: string[] = []
afterAll(async () => {
  const token = await sandbox.admin()
  for (const museum of museums) {
    const { json } = await call(
      'GET',
      `/api/user-museum-memberships?where[museum][equals]=${museum}&depth=0&limit=50`,
    )
    for (const row of json.docs ?? []) {
      await call('DELETE', `/api/user-museum-memberships/${row.id}`, { token })
    }
    await call('DELETE', `/api/museums/${museum}`, { token })
  }
  await sandbox.cleanup()
})
const fresh = () => Math.random().toString(36).slice(2, 9)

describe('deleting an account', () => {
  it('removes its museum memberships', async () => {
    const [director, curator] = await Promise.all([sandbox.user('dir'), sandbox.user('cur')])
    const created = await call('POST', '/api/museums', {
      token: director.token,
      body: {
        name: `qa1210-${fresh()}`,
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

    const gone = await call('DELETE', `/api/users/${director.id}`, { token: director.token })
    expect(gone.status).toBe(200)

    const rows = await call(
      'GET',
      `/api/user-museum-memberships?where[museum][equals]=${museum}&depth=0&limit=50`,
    )
    const ghosts = (rows.json.docs as { user: string }[]).filter((row) => row.user === director.id)
    expect(ghosts).toEqual([])
  })
})
