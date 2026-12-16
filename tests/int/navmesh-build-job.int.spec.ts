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
  navBuildKey,
  type NavGeometry,
} from '@/features/tour-navigation/lib/nav-geometry-codec'
import { mapNavigationMeshes } from '@/features/tour-navigation/lib/map-nav-geometry'
import { museumNavigationPath } from '@/features/tour-navigation/lib/navigation'
import { NAVMESH_QUEUE } from '@/features/tour-navigation/lib/visitor-navmeshes'
import { createTwoFloorMuseumMap, TWO_FLOOR } from '@/mocks/two-floor-museum.mock'
import { buildMuseumNavMeshes } from '@/tasks/buildMuseumNavMeshes'
import { requireMongoDB } from '../helpers/mongodb'

const typed = ({ positions, indices }: { positions: number[]; indices: number[] }) => ({
  positions: Float32Array.from(positions),
  indices: Uint32Array.from(indices),
})

describe('the navigation geometry codec', () => {
  const plain = {
    positions: [0, 0, 0, 1, 0, 0, 0, 0, 1, 1.25, 2.5, -3.75],
    indices: [0, 1, 2, 1, 3, 2],
  }
  const input = typed(plain)

  it('round-trips the triangles', () => {
    const decoded = decodeNavGeometry(encodeNavGeometry(input))!
    expect(Array.from(decoded.positions)).toEqual(plain.positions)
    expect(Array.from(decoded.indices)).toEqual(plain.indices)
  })

  it('rejects what is not a whole, consistent geometry', () => {
    const { positions, indices } = encodeNavGeometry(input)
    const past = encodeNavGeometry(typed({ ...plain, indices: [0, 1, 4] }))
    const notFinite = encodeNavGeometry(
      typed({ positions: [0, 0, 0, Number.NaN, 0, 0], indices: [0, 1, 1] }),
    )
    expect(decodeNavGeometry(null)).toBeNull()
    expect(decodeNavGeometry({ positions })).toBeNull()
    expect(decodeNavGeometry({ positions, indices: 'not base64!' })).toBeNull()
    // A truncated array: a vertex short of its last coordinate.
    expect(decodeNavGeometry({ positions: btoa('\0\0\0\0'), indices })).toBeNull()
    expect(decodeNavGeometry(past)).toBeNull()
    expect(decodeNavGeometry(notFinite)).toBeNull()
  })

  it('names a build by its triangles and its floor connections', async () => {
    const map = createTwoFloorMuseumMap()
    const moved = typed({ ...plain, positions: plain.positions.map((v) => v + 1) })
    const key = await navBuildKey(input, map.nodes)
    expect(await navBuildKey(typed(plain), structuredClone(map.nodes))).toBe(key)
    expect(await navBuildKey(moved, map.nodes)).not.toBe(key)
    expect(await navBuildKey(input, {})).not.toBe(key)
  })
})

let payload: Payload
const suffix = Math.random().toString(36).slice(2, 8)
let museumId: string | undefined
const map = createTwoFloorMuseumMap()

/** The two-floor prototype's walkable triangles, as the editor collects them. */
function prototypeGeometry(lift = 0): NavGeometry {
  const meshes = mapNavigationMeshes(map.nodes)
  const [positions, indices] = getPositionsAndIndices(meshes)
  for (const mesh of meshes) mesh.geometry.dispose()
  return typed({ positions: positions.map((v, i) => (i % 3 === 1 ? v + lift : v)), indices })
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
          { hasError: { not_equals: true } },
        ],
      },
      depth: 0,
      overrideAccess: true,
    })
  ).docs

const save = (geometry: NavGeometry, savedMap = map) =>
  payload.update({
    collection: 'museums',
    id: museumId!,
    depth: 0,
    overrideAccess: true,
    data: { map: savedMap, navGeometry: encodeNavGeometry(geometry) } as never,
  })

const storedGeometry = async () =>
  (
    await payload.find({
      collection: 'museum-nav-geometries',
      where: { museum: { equals: museumId } },
      depth: 0,
      overrideAccess: true,
    })
  ).docs[0]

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
    expect(docs[0]!.hash).toBe(await navBuildKey(geometry, map.nodes))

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
    await expect(
      payload.update({
        collection: 'museums',
        id: museumId!,
        overrideAccess: true,
        data: { navGeometry: { positions: btoa('\0\0\0\0'), indices: '' } } as never,
      }),
    ).rejects.toThrow(/malformed/)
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
    expect(museum.navMeshSource).toBe(await navBuildKey(prototypeGeometry(0.01), map.nodes))
    const ground = TWO_FLOOR.groundSpot as Vec3
    // The saved triangles sit 1 cm higher than the map's own.
    const [x, y, z] = TWO_FLOOR.upperSpot as Vec3
    const upper: Vec3 = [x, y + 0.01, z]
    for (const mesh of [museum.navMesh, museum.navMeshWheelchair]) {
      const path = museumNavigationPath(mesh as never, ground, upper)
      expect(path?.at(-1)?.[1]).toBeCloseTo(upper[1], 1)
    }
  })

  // Regression: undoing a walkable change before its build ran returned
  // early (the museum's navmeshes already came from the restored triangles),
  // so the waiting build of the undone triangles later replaced them.
  it('supersedes the waiting build when a save restores the built triangles', async () => {
    const built = prototypeGeometry(0.01)
    await save(prototypeGeometry(0.015))
    expect(await pendingBuilds()).toHaveLength(1)
    await save(built)
    expect((await storedGeometry())!.hash).toBe(await navBuildKey(built, map.nodes))
    expect(await pendingBuilds()).toHaveLength(1)
  })

  // Regression: the server skipped a save whose triangles matched the stored
  // ones, though the build for them had failed: nothing rebuilt the routes
  // until a walkable surface changed, and the editor waited forever.
  it('queues the build again when the last one failed', async () => {
    const geometry = prototypeGeometry(0.02)
    await save(geometry)
    await payload.update({
      collection: 'payload-jobs',
      where: { 'input.museumId': { equals: museumId } },
      data: { hasError: true },
      overrideAccess: true,
    })
    expect(await pendingBuilds()).toHaveLength(0)
    await save(geometry)
    expect(await pendingBuilds()).toHaveLength(1)
  })

  // Regression: the build reads the stairs and lifts from the map, but only
  // the triangles named a build, so moving a lift (no walkable surface)
  // left visitors on the old floor links.
  it('rebuilds when a lift moves, with the same triangles', async () => {
    const geometry = prototypeGeometry(0.03)
    await save(geometry)
    const before = (await storedGeometry())!.hash
    const moved = structuredClone(map)
    const lift = moved.nodes['elevator_two_floor_main'] as { position: [number, number, number] }
    lift.position = [lift.position[0] + 1, lift.position[1], lift.position[2]]
    await save(geometry, moved)
    expect((await storedGeometry())!.hash).not.toBe(before)
  })

  // Regression: a map with nothing left to walk on kept its old navmeshes
  // (the editor sent no triangles), so visitors routed over removed floors.
  it('empties the routes of a map with nothing to walk on', async () => {
    await save({ positions: new Float32Array(), indices: new Uint32Array() })
    const req = await createLocalReq({}, payload)
    expect(await buildMuseumNavMeshes(req, museumId!)).toEqual({ status: 'built' })
    const museum = await payload.findByID({
      collection: 'museums',
      id: museumId!,
      depth: 0,
      overrideAccess: true,
    })
    const ground = TWO_FLOOR.groundSpot as Vec3
    expect(museumNavigationPath(museum.navMesh as never, ground, ground)).toBeNull()
  })

  it('ends a build whose museum was deleted while it waited', async () => {
    const req = await createLocalReq({}, payload)
    expect(await buildMuseumNavMeshes(req, '000000000000000000000000')).toEqual({
      status: 'no-geometry',
    })
  })
})
