import { afterAll, describe, expect, it } from 'vitest'
import { call, Sandbox } from './helpers'

/**
 * Nightly QA 2026-12-03 (area B1: doors as the source of truth).
 *
 * `Museums.map` is a bare `json` field: whatever the director sends is stored.
 * Doors are now read from the stored node (`src/lib/pascal/doors.ts`) and the
 * visitor pages parse the whole map with Pascal's `validateBuildJson`
 * (`useMuseumMapData`); ONE schema-invalid door (swingAngle "abc" or -5,
 * operationState 7 or "x", unknown doorType/openingKind) makes the parse fail,
 * the page shows "Map not available" (bare Box under the header, see
 * map-not-available-hidden) and every visitor of the museum loses the 3D map,
 * the 2D plan, directions and the tour map, with no console error. The save
 * itself answers 200.
 *
 * Correct behaviour: a map that Pascal cannot parse is refused (4xx) on save,
 * so the previous good map stays.
 */
const sandbox = new Sandbox()
const museums: string[] = []
afterAll(async () => {
  const token = await sandbox.admin()
  for (const id of museums) await call('DELETE', `/api/museums/${id}`, { token })
  await sandbox.cleanup()
})

describe('museum map with a schema-invalid door', () => {
  it('is refused on save', async () => {
    const [director, list] = await Promise.all([
      sandbox.user('director'),
      call('GET', '/api/museums?limit=50&depth=0'),
    ])
    // A valid map to start from: any seeded museum with doors.
    type MapNode = { type: string; swingAngle?: unknown }
    const donor = (list.json.docs as { map?: { nodes: Record<string, MapNode> } }[]).find((m) =>
      Object.values(m.map?.nodes ?? {}).some((node) => node.type === 'door'),
    )
    if (!donor?.map) throw new Error('no seeded museum with a door')
    const created = await call('POST', '/api/museums', {
      token: director.token,
      body: {
        name: `qa1203b-${Math.random().toString(36).slice(2, 8)}`,
        shortDescription: 'qa',
        ticketInfo: { label: 'Tickets' },
        location: { address: 'Via QA 1', city: 'Bologna', latlng: [11.34, 44.49] },
      },
    })
    if (created.status !== 201) throw new Error(`museum create failed: ${created.status}`)
    const id = created.json.doc.id as string
    museums.push(id)

    const map = structuredClone(donor.map)
    const door = Object.values(map.nodes).find((node) => node.type === 'door')!
    door.swingAngle = 'abc'
    const saved = await call('PATCH', `/api/museums/${id}`, {
      token: director.token,
      body: { map },
    })
    expect(saved.status).toBeGreaterThanOrEqual(400)
    expect(saved.status).toBeLessThan(500)
  })
})
