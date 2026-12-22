/**
 * Regressions from the PR #60 review on when a map save queues its navmesh
 * build (`acceptNavGeometry`, `buildMuseumNavMeshes`):
 *  - a build left `processing` by a server killed mid-build blocked every
 *    later build of that museum for good;
 *  - undoing a change while its build waited kept the undone map's routes;
 *  - a save that failed after its hooks ran still replaced the pending build
 *    (and the stored triangles) with those of a map never saved.
 * Real MongoDB through the Local API, on the two-floor prototype.
 */
import { getPositionsAndIndices } from 'navcat/three'
import { createLocalReq, getPayload, type Payload } from 'payload'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import config from '@/payload.config'
import {
  encodeNavGeometry,
  navBuildKey,
  type NavGeometry,
} from '@/features/tour-navigation/lib/nav-geometry-codec'
import { mapNavigationMeshes } from '@/features/tour-navigation/lib/map-nav-geometry'
import { NAVMESH_QUEUE } from '@/features/tour-navigation/lib/visitor-navmeshes'
import { createTwoFloorMuseumMap } from '@/mocks/two-floor-museum.mock'
import { buildMuseumNavMeshes } from '@/tasks/buildMuseumNavMeshes'
import { requireMongoDB } from '../helpers/mongodb'

let payload: Payload
const suffix = Math.random().toString(36).slice(2, 8)
let museumId: string | undefined
const map = createTwoFloorMuseumMap()

/** The prototype's walkable triangles, raised by `lift` metres (a new build key). */
function geometry(lift: number): NavGeometry {
  const meshes = mapNavigationMeshes(map.nodes)
  const [positions, indices] = getPositionsAndIndices(meshes)
  for (const mesh of meshes) mesh.geometry.dispose()
  return {
    positions: Float32Array.from(positions.map((v, i) => (i % 3 === 1 ? v + lift : v))),
    indices: Uint32Array.from(indices),
  }
}
const keyOf = (lift: number) => navBuildKey(geometry(lift), map.nodes)

const ofMuseum = () => ({ 'input.museumId': { equals: museumId } })
/** Builds the queue would still run: not done, not failed, not taken. */
const runnableBuilds = async () =>
  (
    await payload.find({
      collection: 'payload-jobs',
      where: {
        and: [
          ofMuseum(),
          { completedAt: { exists: false } },
          { hasError: { not_equals: true } },
          { processing: { not_equals: true } },
        ],
      },
      depth: 0,
      overrideAccess: true,
    })
  ).docs

const save = (lift: number, data: Record<string, unknown> = {}) =>
  payload.update({
    collection: 'museums',
    id: museumId!,
    depth: 0,
    overrideAccess: true,
    data: { map, navGeometry: encodeNavGeometry(geometry(lift)), ...data } as never,
  })

const storedHash = async () =>
  (
    await payload.find({
      collection: 'museum-nav-geometries',
      where: { museum: { equals: museumId } },
      depth: 0,
      overrideAccess: true,
    })
  ).docs[0]?.hash

const navMeshSource = async () =>
  (
    await payload.findByID({
      collection: 'museums',
      id: museumId!,
      depth: 0,
      select: { navMeshSource: true },
      overrideAccess: true,
    })
  ).navMeshSource

describe('queueing the navmesh build of a saved map', { timeout: 180_000 }, () => {
  beforeAll(async () => {
    await requireMongoDB()
    payload = await getPayload({ config: await config })
    const museum = await payload.create({
      collection: 'museums',
      locale: 'en',
      overrideAccess: true,
      data: {
        name: `Navmesh queue ${suffix}`,
        accessibility: { isAccessible: false },
        shortDescription: 'Navmesh queue spec',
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
      .delete({ collection: 'payload-jobs', where: ofMuseum(), overrideAccess: true })
      .catch(() => undefined)
    await payload
      .delete({ collection: 'museums', id: museumId, overrideAccess: true })
      .catch(() => undefined)
  })

  it('keeps the pending build when the save fails after its hooks', async () => {
    await save(0.01)
    const [pending] = await runnableBuilds()
    expect(pending).toBeDefined()
    // Field validation runs after the collection's beforeChange hooks.
    await expect(save(0.02, { name: '' })).rejects.toThrow()
    expect((await runnableBuilds()).map(({ id }) => id)).toEqual([pending!.id])
    expect(await storedHash()).toBe(await keyOf(0.01))
  })

  it('builds again after a build was left processing by a killed server', async () => {
    // The server died mid-build an hour ago: the job stays taken for good.
    await payload.db.collections['payload-jobs']!.updateMany(
      { 'input.museumId': museumId },
      { $set: { processing: true, updatedAt: new Date(Date.now() - 60 * 60_000) } },
      { timestamps: false },
    )
    expect(await runnableBuilds()).toHaveLength(0)
    await save(0.01)
    expect(await runnableBuilds()).toHaveLength(1)
    await payload.jobs.run({ queue: NAVMESH_QUEUE, where: ofMuseum(), limit: 1 })
    expect(await navMeshSource()).toBe(await keyOf(0.01))
  })

  it('rebuilds the saved map when a change is undone while its build waits', async () => {
    const req = await createLocalReq({}, payload)
    await save(0.04)
    await buildMuseumNavMeshes(req, museumId!)
    expect(await navMeshSource()).toBe(await keyOf(0.04))
    // B is saved, then undone back to A before B's build ran.
    await save(0.05)
    await save(0.04)
    expect(await storedHash()).toBe(await keyOf(0.04))
    expect(await runnableBuilds()).toHaveLength(1)
  })
})
