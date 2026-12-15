/**
 * Saving a map builds its visitor navmeshes on the server (docs/tour-navigation.md
 * → Saving the map): the editor sends the walkable triangles
 * (`nav-geometry-codec.ts`), the museum's `acceptNavGeometry` hook stores them
 * and queues `buildMuseumNavMeshes`, and the job builds both navmeshes in a
 * worker thread. Real MongoDB through the Local API, on the two-floor
 * prototype, so the stored navmeshes must still join the floors.
 */
import { getPositionsAndIndices } from 'navcat/three'
import type { Vec3 } from 'navcat'
import { createLocalReq, getPayload, type Payload } from 'payload'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import config from '@/payload.config'
import {
  decodeNavGeometry,
  encodeNavGeometry,
  navGeometryHash,
  type EncodedNavGeometry,
} from '@/features/tour-navigation/lib/nav-geometry-codec'
import { mapNavigationMeshes } from '@/features/tour-navigation/lib/map-nav-geometry'
import { museumNavigationPath } from '@/features/tour-navigation/lib/navigation'
import { NAVMESH_QUEUE } from '@/features/tour-navigation/lib/visitor-navmeshes'
import { createTwoFloorMuseumMap, TWO_FLOOR } from '@/mocks/two-floor-museum.mock'
import { buildMuseumNavMeshes } from '@/tasks/buildMuseumNavMeshes'
import { requireMongoDB } from '../helpers/mongodb'

describe('the navigation geometry codec', () => {
  const input = {
    positions: [0, 0, 0, 1, 0, 0, 0, 0, 1, 1.25, 2.5, -3.75],
    indices: [0, 1, 2, 1, 3, 2],
  }

  it('round-trips the triangles', () => {
    const decoded = decodeNavGeometry(encodeNavGeometry(input))!
    expect(Array.from(decoded.positions)).toEqual(input.positions)
    expect(Array.from(decoded.indices)).toEqual(input.indices)
  })

  it('rejects what is not a whole, consistent geometry', () => {
    const { positions, indices } = encodeNavGeometry(input)
    const past = encodeNavGeometry({ ...input, indices: [0, 1, 4] })
    const notFinite = encodeNavGeometry({
      positions: [0, 0, 0, Number.NaN, 0, 0],
      indices: [0, 1, 1],
    })
    expect(decodeNavGeometry(null)).toBeNull()
    expect(decodeNavGeometry({ positions })).toBeNull()
    expect(decodeNavGeometry({ positions, indices: 'not base64!' })).toBeNull()
    // A truncated array: a vertex short of its last coordinate.
    expect(decodeNavGeometry({ positions: btoa('\0\0\0\0'), indices })).toBeNull()
    expect(decodeNavGeometry(past)).toBeNull()
    expect(decodeNavGeometry(notFinite)).toBeNull()
  })

  it('names a geometry by its content', async () => {
    const encoded = encodeNavGeometry(input)
    const moved = encodeNavGeometry({ ...input, positions: input.positions.map((v) => v + 1) })
    expect(await navGeometryHash(encoded)).toBe(await navGeometryHash({ ...encoded }))
    expect(await navGeometryHash(encoded)).not.toBe(await navGeometryHash(moved))
  })
})

let payload: Payload
const suffix = Math.random().toString(36).slice(2, 8)
let museumId: string | undefined
const map = createTwoFloorMuseumMap()

/** The two-floor prototype's walkable triangles, as the editor sends them. */
function prototypeGeometry(lift = 0): EncodedNavGeometry {
  const meshes = mapNavigationMeshes(map.nodes)
  const [positions, indices] = getPositionsAndIndices(meshes)
  for (const mesh of meshes) mesh.geometry.dispose()
  return encodeNavGeometry({
    positions: positions.map((v, i) => (i % 3 === 1 ? v + lift : v)),
    indices,
  })
}

const pendingBuilds = async () =>
  (
    await payload.find({
      collection: 'payload-jobs',
      where: {
        and: [
          { taskSlug: { equals: 'buildMuseumNavMeshes' } },
          { 'input.museumId': { equals: museumId } },
          { completedAt: { exists: false } },
        ],
      },
      depth: 0,
      overrideAccess: true,
    })
  ).docs

const save = (navGeometry: EncodedNavGeometry) =>
  payload.update({
    collection: 'museums',
    id: museumId!,
    depth: 0,
    overrideAccess: true,
    data: { map, navGeometry } as never,
  })

describe('saving a map with its walkable triangles', { timeout: 120_000 }, () => {
  beforeAll(async () => {
    await requireMongoDB()
    payload = await getPayload({ config: await config })
    const museum = await payload.create({
      collection: 'museums',
      locale: 'en',
      overrideAccess: true,
      data: {
        name: `Navmesh job ${suffix}`,
        accessibility: { isAccessible: false },
        shortDescription: 'Navmesh job spec',
        ticketInfo: { label: 'free' },
        location: { address: 'x', city: 'Test', latlng: [9.19, 45.46] },
        map,
      } as never,
    })
    museumId = String(museum.id)
  }, 60_000)

  afterAll(async () => {
    if (!museumId) return
    await payload
      .delete({
        collection: 'payload-jobs',
        where: { 'input.museumId': { equals: museumId } },
        overrideAccess: true,
      })
      .catch(() => undefined)
    await payload
      .delete({ collection: 'museums', id: museumId, overrideAccess: true })
      .catch(() => undefined)
  })

  it('stores the triangles and queues one build, and none for the same triangles', async () => {
    const geometry = prototypeGeometry()
    await save(geometry)
    const [build] = await pendingBuilds()
    expect(build).toMatchObject({ queue: NAVMESH_QUEUE })
    const { docs } = await payload.find({
      collection: 'museum-nav-geometries',
      where: { museum: { equals: museumId } },
      depth: 0,
      overrideAccess: true,
    })
    expect(docs).toHaveLength(1)
    expect(docs[0]!.hash).toBe(await navGeometryHash(geometry))

    // An autosave that changed no walkable surface queues nothing.
    await save(geometry)
    expect(await pendingBuilds()).toHaveLength(1)
  })

  it('keeps only the latest save waiting', async () => {
    await save(prototypeGeometry(0.01))
    const builds = await pendingBuilds()
    expect(builds).toHaveLength(1)
  })

  it('refuses a malformed geometry', async () => {
    await expect(save({ positions: btoa('\0\0\0\0'), indices: '' })).rejects.toThrow(/malformed/)
  })

  it('builds navmeshes in a worker that join the floors', async () => {
    const req = await createLocalReq({}, payload)
    expect(await buildMuseumNavMeshes(req, museumId!)).toEqual({ status: 'built' })
    const museum = await payload.findByID({
      collection: 'museums',
      id: museumId!,
      depth: 0,
      overrideAccess: true,
    })
    expect(museum.navMeshSource).toBe(await navGeometryHash(prototypeGeometry(0.01)))
    const ground = TWO_FLOOR.groundSpot as Vec3
    // The saved triangles sit 1 cm higher than the map's own.
    const [x, y, z] = TWO_FLOOR.upperSpot as Vec3
    const upper: Vec3 = [x, y + 0.01, z]
    for (const mesh of [museum.navMesh, museum.navMeshWheelchair]) {
      const path = museumNavigationPath(mesh as never, ground, upper)
      expect(path?.at(-1)?.[1]).toBeCloseTo(upper[1], 1)
    }
  })

  it('ends a build whose museum was deleted while it waited', async () => {
    const req = await createLocalReq({}, payload)
    expect(await buildMuseumNavMeshes(req, '000000000000000000000000')).toEqual({
      status: 'no-geometry',
    })
  })
})
