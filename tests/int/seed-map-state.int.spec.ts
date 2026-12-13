import { getPayload, type Payload } from 'payload'
import { beforeAll, describe, expect, it } from 'vitest'
import config from '@/payload.config'
import { museumMapKit, placeWorkItems } from '../../scripts/map-kit'
import {
  mapIsAsSeeded,
  mapIsLegacySeed,
  mapState,
  readSeedMapState,
  saveSeedMapState,
  workPlacements,
} from '../../scripts/seed-map-state'
import { requireMongoDB } from '../helpers/mongodb'

/**
 * The protected seed's state (`scripts/seed-map-state.ts`): a map is
 * recognised as the seed's own across serialization and deploy-specific asset
 * URLs, and any staff edit -- a wall moved, a work moved -- breaks the match
 * so the seed leaves the map alone.
 */

function smallMap() {
  const kit = museumMapKit('state')
  const level = kit.level('Ground floor', 0, 3.8)
  kit.room(level, 'Hall', 'R1', [0, 0, 10, 8], kit.palette.stone)
  kit.wall(level, 'North wall', [0, 8], [10, 8])
  const map = kit.map()
  return placeWorkItems(
    map,
    { level },
    { one: { level: 'level', position: [3, 3] }, two: { level: 'level', position: [6, 3] } },
    [
      { key: 'one', id: 'object-1', name: 'One' },
      { key: 'two', id: 'object-2', name: 'Two' },
    ],
    'state',
  )
}

type MutableMap = ReturnType<typeof smallMap>
const nodesOf = (map: MutableMap) => map.nodes as Record<string, Record<string, unknown>>
const item = (map: MutableMap, objectId: string) =>
  Object.values(nodesOf(map)).find(
    (node) => node.type === 'item' && (node.asset as { id?: string })?.id === objectId,
  )!
const wall = (map: MutableMap) => Object.values(nodesOf(map)).find((node) => node.type === 'wall')!

describe('the protected seed state', () => {
  const map = smallMap()
  const state = mapState(map)

  it('recognises the map it wrote', () => {
    expect(mapIsAsSeeded(map, state)).toBe(true)
  })

  it('ignores node order and the deploy-specific work asset URLs', () => {
    const copy = structuredClone(map)
    copy.nodes = Object.fromEntries(Object.entries(copy.nodes).reverse()) as MutableMap['nodes']
    for (const node of Object.values(nodesOf(copy))) {
      if (node.type === 'item')
        (node.asset as Record<string, unknown>).src = 'https://deploy/model.glb'
    }
    expect(mapIsAsSeeded(copy, state)).toBe(true)
  })

  it('treats a moved wall as staff work', () => {
    const edited = structuredClone(map)
    const host = wall(edited)
    host.end = [1, 9]
    expect(mapIsAsSeeded(edited, state)).toBe(false)
  })

  it('treats a moved work as staff work', () => {
    const edited = structuredClone(map)
    const moved = item(edited, 'object-1')
    moved.position = [4, 0, 3]
    expect(mapIsAsSeeded(edited, state)).toBe(false)
  })

  it('treats a work taken off the map as staff work', () => {
    const edited = structuredClone(map)
    delete edited.nodes[item(edited, 'object-2').id as keyof MutableMap['nodes']]
    expect(mapIsAsSeeded(edited, state)).toBe(false)
  })

  it('recognises an old seed map by structure, object ids and positions', () => {
    // The old seed gave items random ids and the deploy's asset origin.
    const legacy = structuredClone(map)
    let next = 0
    for (const node of Object.values(nodesOf(legacy))) {
      if (node.type !== 'item') continue
      ;(node.asset as Record<string, unknown>).src = 'https://deploy/model.glb'
      delete legacy.nodes[node.id as keyof MutableMap['nodes']]
      node.id = `item_random_${next++}`
      legacy.nodes[node.id as keyof MutableMap['nodes']] = node as never
    }
    expect(mapIsLegacySeed(legacy, { map, placements: workPlacements(map) })).toBe(true)
    const moved = item(legacy, 'object-1')
    moved.position = [4, 0, 3]
    expect(mapIsLegacySeed(legacy, { map, placements: workPlacements(map) })).toBe(false)
  })
})

describe('the seed state marker', () => {
  let payload: Payload

  beforeAll(async () => {
    await requireMongoDB()
    payload = await getPayload({ config: await config })
  }, 60_000)

  it('saves, reads and updates the marker of a museum', async () => {
    const museumKey = `spec_${Math.random().toString(36).slice(2, 8)}`
    const state = {
      mapVersion: 2,
      structureHash: 'a'.repeat(64),
      placementsHash: 'b'.repeat(64),
    }
    try {
      expect(await readSeedMapState(payload, museumKey)).toBeNull()
      await saveSeedMapState(payload, museumKey, state)
      expect(await readSeedMapState(payload, museumKey)).toEqual(state)
      await saveSeedMapState(payload, museumKey, { ...state, mapVersion: 3 })
      expect((await readSeedMapState(payload, museumKey))?.mapVersion).toBe(3)
    } finally {
      await payload
        .delete({
          collection: 'seedState',
          where: { museumKey: { equals: museumKey } },
          overrideAccess: true,
        })
        .catch(() => undefined)
    }
  })
})
