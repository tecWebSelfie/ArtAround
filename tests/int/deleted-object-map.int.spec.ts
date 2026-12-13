import { getPayload, type Payload } from 'payload'
import { ItemNode, LevelNode } from '@pascal-app/core'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import config from '@/payload.config'
import { createMuseumMap } from '@/mocks/museum.mock'
import { placedObjectIds } from '@/features/tour-navigation/lib/tour-navigation'
import { withoutObjectNodes } from '@/features/object-models/lib/object-assets'
import { requireMongoDB } from '../helpers/mongodb'

/**
 * Deleting a catalog object takes its nodes off every museum map
 * (`Objects` afterDelete → `withoutObjectNodes`): before, the map kept a node
 * whose object no longer existed, still drawn in the editor and the viewer.
 * Real MongoDB through the Local API, since the cleanup runs in the hooks.
 */
let payload: Payload
const suffix = Math.random().toString(36).slice(2, 8)
const created: { collection: 'objects' | 'museums'; id: string }[] = []

async function make(collection: 'objects' | 'museums', data: Record<string, unknown>) {
  const doc = await payload.create({
    collection,
    data: data as never,
    locale: 'en',
    context: { skipMintModelGeneration: true },
    overrideAccess: true,
  } as never)
  created.push({ collection, id: String((doc as { id: string }).id) })
  return doc as unknown as { id: string }
}

/** A museum map placing `objectIds` (one may repeat), as the editor saves it. */
function mapWith(objectIds: string[]) {
  const map = createMuseumMap(`dom_${suffix}`, { width: 12, depth: 8, partitions: [] })
  const level = LevelNode.parse(
    Object.values(map.nodes).find((node) => LevelNode.safeParse(node).success),
  )
  const items = objectIds.map((id, index) =>
    ItemNode.parse({
      parentId: level.id,
      position: [2 + index, 0, 2],
      asset: {
        id,
        name: id,
        category: 'museum-objects',
        src: 'http://localhost:3000/models/Avatar.glb',
        thumbnail: '',
      },
    }),
  )
  map.nodes[level.id] = level
  for (const item of items) map.nodes[item.id] = item
  level.children = [...(level.children ?? []), ...items.map(({ id }) => id)]
  return map
}

const museumBase = (name: string) => ({
  name,
  accessibility: { isAccessible: false },
  shortDescription: 'Deleted object spec',
  ticketInfo: { label: 'free' },
  location: { address: 'x', city: 'Test', latlng: [9.19, 45.46] },
})

type StoredMap = { nodes: Record<string, { children?: string[] }> }
const storedMuseum = async (id: string) =>
  (await payload.findByID({
    collection: 'museums',
    id,
    depth: 0,
    overrideAccess: true,
  })) as unknown as {
    map: StoredMap
    objects?: string[]
  }

beforeAll(async () => {
  await requireMongoDB()
  payload = await getPayload({ config: await config })
}, 60_000)

afterAll(async () => {
  for (const { collection, id } of [...created].reverse()) {
    await payload.delete({ collection, id, overrideAccess: true }).catch(() => undefined)
  }
})

describe('a deleted object', () => {
  it('leaves no node on the museum maps that placed it', async () => {
    const [gone, kept] = [
      await make('objects', { name: `DOM gone ${suffix}` }),
      await make('objects', { name: `DOM kept ${suffix}` }),
    ]
    // Placed twice in one museum, once in another, next to a work that stays.
    const first = await make('museums', {
      ...museumBase(`DOM 1 ${suffix}`),
      map: mapWith([gone.id, kept.id, gone.id]),
    })
    const second = await make('museums', {
      ...museumBase(`DOM 2 ${suffix}`),
      map: mapWith([gone.id]),
    })

    await payload.delete({ collection: 'objects', id: gone.id, overrideAccess: true })

    for (const [museum, remaining] of [
      [first, [kept.id]],
      [second, []],
    ] as const) {
      const { map, objects } = await storedMuseum(museum.id)
      expect([...placedObjectIds(map)]).toEqual(remaining)
      expect(objects ?? []).toEqual(remaining)
      // No parent still lists a removed node as its child.
      const children = Object.values(map.nodes).flatMap((node) => node.children ?? [])
      expect(children.every((id) => typeof id !== 'string' || id in map.nodes)).toBe(true)
    }
  })
})

describe('withoutObjectNodes', () => {
  it('returns the same map when the object is not on it', () => {
    const map = mapWith(['a'])
    expect(withoutObjectNodes(map, 'b')).toBe(map)
  })

  it('removes the nodes from the parents and the roots', () => {
    const map = mapWith(['a', 'b'])
    const [nodeA] = Object.entries(map.nodes).find(
      ([, node]) => (node as { asset?: { id?: string } }).asset?.id === 'a',
    )!
    const next = withoutObjectNodes({ ...map, rootNodeIds: [...map.rootNodeIds, nodeA] }, 'a')
    expect([...placedObjectIds(next)]).toEqual(['b'])
    expect(next.rootNodeIds).not.toContain(nodeA)
    expect(JSON.stringify(next)).not.toContain(`"${nodeA}"`)
  })
})
