import { generateSoloNavMesh } from 'navcat/blocks'
import { getPositionsAndIndices } from 'navcat/three'
import {
  createDefaultQueryFilter,
  findPath,
  FindPathResultFlags,
  type NavMesh,
  type Vec3,
} from 'navcat'
import { getPayload, type Payload } from 'payload'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import config from '@/payload.config'
import { levelAtHeight, levelOf } from '@/lib/pascal/levels'
import {
  addFloorConnections,
  LIFT_FLAG,
  liftLandings,
  STAIR_FLAG,
  stairEnds,
} from '@/lib/pascal/floor-connections'
import { mapNavigationMeshes } from '@/lib/pascal/map-nav-geometry'
import { museumNavigationPath } from '@/lib/pascal/navigation'
import { museumNavMeshOptions, wheelchairNavMeshOptions } from '@/lib/pascal/navmesh-options'
import { createTwoFloorMuseumMap, TWO_FLOOR } from '@/mocks/two-floor-museum.mock'
import { requireMongoDB } from '../helpers/mongodb'

/**
 * The two-floor prototype: before any navigation code reads floors, the
 * saved navmeshes must join them, walkers by the stair or the lift and
 * wheelchairs by the lift only, and keep those links through the database.
 * Floors are islands of one stacked mesh, joined only by off-mesh
 * connections (`floor-connections.ts`). Generated the way the seed generates
 * (`mapNavigationMeshes`, the map's nodes without Pascal mounted), at the
 * saved cell size.
 */

const ground = TWO_FLOOR.groundSpot as Vec3
const upper = TWO_FLOOR.upperSpot as Vec3
const near = ([x, , z]: Vec3, [px, pz]: readonly [number, number]) =>
  Math.hypot(x - px, z - pz) < 0.6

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

  it('places the stair and lift ends on the floors they join', () => {
    const [{ foot, head }] = stairEnds(map.nodes) as [ReturnType<typeof stairEnds>[number]]
    expect([foot.levelId, head.levelId]).toEqual(['level_two_floor', 'level_two_floor_upper'])
    expect(near(foot.position, TWO_FLOOR.stairFoot)).toBe(true)
    expect(near(head.position, TWO_FLOOR.stairHead)).toBe(true)
    expect(head.position[1]).toBeCloseTo(upper[1])
    const [{ landings }] = liftLandings(map.nodes) as [ReturnType<typeof liftLandings>[number]]
    expect(landings.map(({ levelId }) => levelId)).toEqual([
      'level_two_floor',
      'level_two_floor_upper',
    ])
    expect(near(landings[0]!.position, TWO_FLOOR.liftLanding)).toBe(true)
  })

  it('keeps the floors apart until the connections join them', () => {
    // No flight is walkable geometry: each floor is an island.
    expect(museumNavigationPath(pedestrian, ground, upper)).toBeNull()
    expect(museumNavigationPath(wheelchair, ground, upper)).toBeNull()

    expect(addFloorConnections(pedestrian, map.nodes)).toEqual({ lifts: 1, stairs: 1 })
    expect(addFloorConnections(wheelchair, map.nodes, { stairs: false })).toEqual({
      lifts: 1,
      stairs: 0,
    })
  })

  /** A walker's route that leaves out the connections flagged `excluded`. */
  const avoiding = (excluded: number) => {
    const filter = { ...createDefaultQueryFilter(), excludeFlags: excluded }
    const result = findPath(pedestrian, ground, upper, [0.5, 0.6, 0.5], filter)
    expect(result.flags & FindPathResultFlags.COMPLETE_PATH).toBeTruthy()
    return result.path.map(({ position }) => position)
  }

  it('takes walkers up by stair or by lift, whichever is shorter', () => {
    // From the middle of the hall the lift is nearer than the stair's foot.
    const path = museumNavigationPath(pedestrian, ground, upper)
    expect(path!.at(-1)![1]).toBeCloseTo(upper[1], 1)
    expect(path!.some((point) => near(point, TWO_FLOOR.liftLanding))).toBe(true)
  })

  it('takes walkers who avoid the lift up the stair', () => {
    const path = avoiding(LIFT_FLAG)
    expect(path.some((point) => near(point, TWO_FLOOR.stairFoot))).toBe(true)
    expect(path.some((point) => near(point, TWO_FLOOR.stairHead))).toBe(true)
    expect(path.some((point) => near(point, TWO_FLOOR.liftLanding))).toBe(false)
  })

  it('takes walkers who avoid stairs up by lift', () => {
    const path = avoiding(STAIR_FLAG)
    expect(path.some((point) => near(point, TWO_FLOOR.liftLanding))).toBe(true)
    expect(path.some((point) => near(point, TWO_FLOOR.stairFoot))).toBe(false)
  })

  it('takes wheelchairs up by lift only', () => {
    const path = museumNavigationPath(wheelchair, ground, upper)
    expect(path).not.toBeNull()
    const [lx, lz] = TWO_FLOOR.liftLanding
    expect(path!.some(([x, y, z]) => Math.hypot(x - lx, z - lz) < 0.6 && y < 1)).toBe(true)
    expect(path!.some(([x, y, z]) => Math.hypot(x - lx, z - lz) < 0.6 && y > 3)).toBe(true)
    expect(path!.every(([x]) => x > 2.5)).toBe(true)
  })

  it('keeps the connections through a JSON round trip', () => {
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

    it('keeps the connections through MongoDB', async () => {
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
          navMesh: pedestrian as never,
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
      for (const mesh of [stored.navMesh, stored.navMeshWheelchair]) {
        const restored = mesh as unknown as NavMesh
        expect(climbs(museumNavigationPath(restored, ground, upper))).toBeGreaterThan(3)
      }
    })
  })
})

describe('a stair drawn with risers above the walking climb', { timeout: 120_000 }, () => {
  it('still joins its floors', () => {
    // 22 risers of 17.3 cm: as walkable steps navcat would round each up to
    // 18 one-centimetre voxels, above the 17 a walker climbs, and lose the
    // stair. As a connection the flight's numbers don't matter.
    const map = createTwoFloorMuseumMap({ risers: 22 })
    const { pedestrian } = generate(map)
    addFloorConnections(pedestrian, map.nodes)
    expect(museumNavigationPath(pedestrian, ground, upper)).not.toBeNull()
  })
})
