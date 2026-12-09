import { afterAll, describe, expect, it } from 'vitest'
import { call, Sandbox } from './helpers'

/**
 * Nightly QA 2026-12-09 (area D, flow 3): deleting several objects that sit on
 * the SAME museum map in one request leaves some of their nodes behind.
 *
 * The `Objects` afterDelete hook (src/collections/Objects.ts) reads the map of
 * every museum that places the deleted object, strips that object's nodes
 * (`withoutObjectNodes`) and writes the whole map back. Payload's bulk delete
 * (`DELETE /api/objects?where[...]`) and two concurrent single deletes run the
 * hooks of the docs in parallel, so each hook reads the ORIGINAL map and the
 * last write wins: with three placed objects, only one node is removed and the
 * other two stay on the map pointing at objects that no longer exist (the
 * `museums.objects` index, recomputed from the map, no longer lists them, so
 * the stale nodes are also invisible to any later cleanup that looks the
 * museum up through that index). Deleting one object at a time works.
 *
 * Correct behaviour: after the bulk delete no node of the map places a deleted
 * object, and the node of the object that was not deleted is still there.
 */
const sandbox = new Sandbox()
const museums: string[] = []
afterAll(async () => {
  const token = await sandbox.admin()
  for (const id of museums) await call('DELETE', `/api/museums/${id}`, { token })
  await sandbox.cleanup()
})

const fresh = () => Math.random().toString(36).slice(2, 8)

const node = (type: string, id: string, parentId: string | null, children: string[]) => ({
  object: 'node',
  id,
  type,
  parentId,
  visible: true,
  metadata: {},
  children,
})

/** site > building > level > one placed catalog object per id. */
function scene(objectIds: string[]) {
  const nodes: Record<string, unknown> = {
    site_qa: node('site', 'site_qa', null, ['building_qa']),
    building_qa: node('building', 'building_qa', 'site_qa', ['level_qa']),
    level_qa: node(
      'level',
      'level_qa',
      'building_qa',
      objectIds.map((_, i) => `item_qa${i}`),
    ),
  }
  objectIds.forEach((id, i) => {
    nodes[`item_qa${i}`] = {
      ...node('item', `item_qa${i}`, 'level_qa', []),
      position: [1 + i, 0, 1],
      rotation: [0, 0, 0],
      scale: [1, 1, 1],
      asset: {
        id,
        category: 'museum-objects',
        name: 'Placed work',
        thumbnail: 'http://localhost:3000/models/default-standee.svg',
        source: 'library',
        src: 'http://localhost:3000/models/default-standee.glb',
        dimensions: [0.35, 1.094, 0.26],
        offset: [0, 0, 0],
        rotation: [0, 0, 0],
        scale: [1, 1, 1],
      },
    }
  })
  return { rootNodeIds: ['site_qa'], installedPlugins: ['artaround:museum-plugin'], nodes }
}

describe('deleting objects placed on one map', () => {
  it('bulk delete takes every deleted object off the map', async () => {
    const [owner, director] = await Promise.all([sandbox.user('owner'), sandbox.user('director')])
    // The owner needs to be museum staff to create objects.
    const ownMuseum = await call('POST', '/api/museums', {
      token: owner.token,
      body: {
        name: `qa-${fresh()}`,
        shortDescription: 'qa',
        ticketInfo: { label: 'Tickets' },
        location: { address: 'Via QA 1', city: 'Bologna', latlng: [11.34, 44.49] },
      },
    })
    expect(ownMuseum.status).toBe(201)
    museums.push(ownMuseum.json.doc.id)
    const museum = await call('POST', '/api/museums', {
      token: director.token,
      body: {
        name: `qa-${fresh()}`,
        shortDescription: 'qa',
        ticketInfo: { label: 'Tickets' },
        location: { address: 'Via QA 2', city: 'Bologna', latlng: [11.34, 44.49] },
      },
    })
    expect(museum.status).toBe(201)
    const museumId = museum.json.doc.id as string
    museums.push(museumId)

    const name = `qa-bulk-${fresh()}`
    const make = async (objectName: string) => {
      const res = await call('POST', '/api/objects/create-for-model', {
        token: owner.token,
        body: { name: objectName },
      })
      expect(res.status).toBe(201)
      return res.json.id as string
    }
    const doomed = [await make(name), await make(name), await make(name)]
    const kept = await make(`${name}-kept`)

    const saved = await call('PATCH', `/api/museums/${museumId}`, {
      token: director.token,
      body: { map: scene([...doomed, kept]) },
    })
    expect(saved.status).toBe(200)

    const admin = await sandbox.admin()
    const removed = await call(
      'DELETE',
      `/api/objects?where[name][equals]=${encodeURIComponent(name)}`,
      { token: admin },
    )
    expect(removed.status).toBe(200)
    expect(removed.json.docs).toHaveLength(3)

    const stored = await call('GET', `/api/museums/${museumId}?depth=0`)
    const placed = Object.values(
      stored.json.map.nodes as Record<string, { asset?: { id: string } }>,
    )
      .map((item) => item.asset?.id)
      .filter(Boolean)
    await call('DELETE', `/api/objects/${kept}`, { token: admin })
    // Only the object that was not deleted is still placed.
    expect(placed).toEqual([kept])
  })
})
