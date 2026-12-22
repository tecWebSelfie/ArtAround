import config from '@payload-config'
import { createNavMesh } from 'navcat'
import { getPayload, type Payload } from 'payload'
import { afterAll, beforeAll, expect, it } from 'vitest'

import { museumMapKit } from '../../scripts/map-kit'
import { backfillNavMeshes } from '../../scripts/seed-navmeshes'
import { requireMongoDB } from '../helpers/mongodb'

/**
 * Regression: six museums online had a map but no navmeshes, so their tours
 * opened without entrances, avatar or route, and no boot ever repaired them.
 */
let payload: Payload
const ids: string[] = []
const tag = Math.random().toString(36).slice(2, 8)

function smallMap() {
  const kit = museumMapKit(`backfill-${tag}`)
  const level = kit.level('Ground floor', 0, 3.8)
  kit.room(level, 'Hall', 'R1', [0, 0, 10, 8], kit.palette.stone)
  return kit.map()
}

async function museum(name: string, data: object) {
  const { id } = await payload.create({
    collection: 'museums',
    data: {
      name: `${name} ${tag}`,
      shortDescription: 'Spec museum',
      location: { address: 'Via Test 1', city: 'Bologna', latlng: [11.34, 44.49] },
      ...data,
    } as never,
    overrideAccess: true,
  })
  ids.push(String(id))
  return String(id)
}
const read = (id: string) =>
  payload.findByID({ collection: 'museums', id, depth: 0, overrideAccess: true })

beforeAll(async () => {
  await requireMongoDB()
  payload = await getPayload({ config: await config })
}, 60_000)

afterAll(async () => {
  for (const id of ids) await payload.delete({ collection: 'museums', id, overrideAccess: true })
})

it('builds the missing navmeshes of a stored map, and only those', async () => {
  // A valid navmesh told apart from any built one by its origin.
  const kept = { ...createNavMesh(), origin: [7, 7, 7] }
  const [bare, complete, empty] = [
    await museum('Without routes', { map: smallMap() }),
    await museum('With routes', { map: smallMap(), navMesh: kept, navMeshWheelchair: kept }),
    await museum('Without a map', {}),
  ]
  const before = await read(bare)

  await backfillNavMeshes(payload)

  const after = await read(bare)
  for (const mesh of [after.navMesh, after.navMeshWheelchair]) {
    expect((mesh as { nodes: unknown[] }).nodes.length).toBeGreaterThan(0)
  }
  // The staff's map is only read, and the editor's next save still rebuilds.
  expect(after.map).toEqual(before.map)
  expect(after.navMeshSource ?? null).toBeNull()
  expect((await read(complete)).navMesh).toEqual(kept)
  expect((await read(empty)).navMesh ?? null).toBeNull()

  // A second boot finds nothing left to do for it.
  await backfillNavMeshes(payload)
  expect((await read(bare)).updatedAt).toBe(after.updatedAt)
}, 60_000)
