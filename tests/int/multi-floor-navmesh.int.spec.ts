import { generateSoloNavMesh } from 'navcat/blocks'
import { getPositionsAndIndices } from 'navcat/three'
import type { NavMesh, Vec3 } from 'navcat'
import { getPayload, type Payload } from 'payload'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import config from '@/payload.config'
import { levelAtHeight, levelOf } from '@/lib/pascal/levels'
import { addLiftConnections, liftLandings } from '@/lib/pascal/lift-connections'
import { mapNavigationMeshes } from '@/lib/pascal/map-nav-geometry'
import { museumNavigationPath } from '@/lib/pascal/navigation'
import { museumNavMeshOptions, wheelchairNavMeshOptions } from '@/lib/pascal/navmesh-options'
import { createTwoFloorMuseumMap, TWO_FLOOR } from '@/mocks/two-floor-museum.mock'
import { requireMongoDB } from '../helpers/mongodb'

/**
 * The two-floor prototype: before any navigation code reads floors, the
 * saved navmeshes must join them, walkers by the stair and both profiles by
 * the lift, and keep the lift through the database. Generated the way the
 * seed generates (`mapNavigationMeshes`, the map's nodes without Pascal
 * mounted), at the saved cell size.
 */

const ground = TWO_FLOOR.groundSpot as Vec3
const upper = TWO_FLOOR.upperSpot as Vec3

function generate(map: ReturnType<typeof createTwoFloorMuseumMap>) {
  const meshes = mapNavigationMeshes(map.nodes)
  const [positions, indices] = getPositionsAndIndices(meshes)
  const pedestrian = generateSoloNavMesh({ positions, indices }, museumNavMeshOptions).navMesh
  const wheelchair = generateSoloNavMesh({ positions, indices }, wheelchairNavMeshOptions).navMesh
  for (const mesh of meshes) mesh.geometry.dispose()
  return { pedestrian, wheelchair }
}

const climbs = (path: Vec3[] | null) => (path ? Math.max(...path.map(([, y]) => y)) : null)

// Navmesh generation at 2.5 cm cells is CPU-bound (seconds per profile).
describe('the two-floor prototype navmeshes', { timeout: 120_000 }, () => {
  const map = createTwoFloorMuseumMap()
  let pedestrian: NavMesh
  let wheelchair: NavMesh

  beforeAll(() => {
    const started = performance.now()
    ;({ pedestrian, wheelchair } = generate(map))
    const heap = Math.round(process.memoryUsage().heapUsed / 2 ** 20)
    console.info(
      `two-floor navmeshes generated in ${Math.round(performance.now() - started)}ms, heap ${heap} MiB`,
    )
  }, 120_000)

  it('tells which floor a node and a height are on', () => {
    expect(levelOf(map.nodes, 'stair_two_floor_main')).toBe('level_two_floor')
    expect(levelOf(map.nodes, 'wall_two_floor_upper_1')).toBe('level_two_floor_upper')
    expect(levelOf(map.nodes, 'level_two_floor_upper')).toBe('level_two_floor_upper')
    expect(levelOf(map.nodes, 'missing')).toBeNull()
    expect(levelAtHeight(map.nodes, ground[1])).toBe('level_two_floor')
    // Halfway up the stair still belongs to the floor the visitor left.
    expect(levelAtHeight(map.nodes, 1.9)).toBe('level_two_floor')
    expect(levelAtHeight(map.nodes, upper[1])).toBe('level_two_floor_upper')
  })

  it('lets walkers climb the stair to the first floor', () => {
    const path = museumNavigationPath(pedestrian, ground, upper)
    expect(path).not.toBeNull()
    expect(path!.at(-1)![1]).toBeCloseTo(upper[1], 1)
    // Up the flight on the west side, the only way up without the lift.
    expect(path!.some(([x]) => x < 2.5)).toBe(true)
  })

  it('keeps wheelchairs on the ground floor without the lift', () => {
    expect(museumNavigationPath(wheelchair, ground, upper)).toBeNull()
  })

  it('joins both floors by lift on both meshes', () => {
    const [{ landings }] = liftLandings(map.nodes) as [ReturnType<typeof liftLandings>[number]]
    expect(landings.map(({ levelId }) => levelId)).toEqual([
      'level_two_floor',
      'level_two_floor_upper',
    ])
    expect(landings[0]!.position[0]).toBeCloseTo(TWO_FLOOR.liftLanding[0])
    expect(landings[0]!.position[2]).toBeCloseTo(TWO_FLOOR.liftLanding[1])

    expect(addLiftConnections(wheelchair, map.nodes)).toBe(1)
    expect(addLiftConnections(pedestrian, map.nodes)).toBe(1)
    const path = museumNavigationPath(wheelchair, ground, upper)
    expect(path).not.toBeNull()
    // Through the lift's landings: up at the east side, not by the stair.
    const [lx, lz] = TWO_FLOOR.liftLanding
    expect(path!.some(([x, y, z]) => Math.hypot(x - lx, z - lz) < 0.6 && y < 1)).toBe(true)
    expect(path!.some(([x, y, z]) => Math.hypot(x - lx, z - lz) < 0.6 && y > 3)).toBe(true)
    expect(path!.every(([x]) => x > 2.5)).toBe(true)
  })

  it('keeps the lift through a JSON round trip', () => {
    const restored = JSON.parse(JSON.stringify(wheelchair)) as NavMesh
    expect(climbs(museumNavigationPath(restored, ground, upper))).toBeGreaterThan(3)
  })

  describe('saved on a museum', () => {
    let payload: Payload
    let museumId: string | undefined

    beforeAll(async () => {
      await requireMongoDB()
      payload = await getPayload({ config: await config })
    }, 60_000)

    afterAll(async () => {
      if (museumId) {
        await payload
          .delete({ collection: 'museums', id: museumId, overrideAccess: true })
          .catch(() => undefined)
      }
    })

    it('keeps the lift through MongoDB', async () => {
      // `offMeshConnections` is keyed by number ("0"): MongoDB must keep it a lookup.
      const museum = await payload.create({
        collection: 'museums',
        locale: 'en',
        overrideAccess: true,
        data: {
          name: `Two-floor navmesh ${Math.random().toString(36).slice(2, 8)}`,
          accessibility: { isAccessible: true },
          shortDescription: 'Two-floor navmesh spec',
          ticketInfo: { label: 'free' },
          location: { address: 'x', city: 'Test', latlng: [9.19, 45.46] },
          navMeshWheelchair: wheelchair as never,
        },
      })
      museumId = String(museum.id)
      const stored = await payload.findByID({
        collection: 'museums',
        id: museumId,
        depth: 0,
        overrideAccess: true,
      })
      const restored = stored.navMeshWheelchair as unknown as NavMesh
      expect(climbs(museumNavigationPath(restored, ground, upper))).toBeGreaterThan(3)
    })
  })
})

describe('a stair whose risers exceed the walking climb', { timeout: 120_000 }, () => {
  it('leaves the floors apart', () => {
    // 22 risers of 17.3 cm: navcat rounds each up to 18 one-centimetre
    // voxels, above the 17 the walking profile climbs.
    const { pedestrian } = generate(createTwoFloorMuseumMap({ risers: 22 }))
    expect(museumNavigationPath(pedestrian, ground, upper)).toBeNull()
  })
})
