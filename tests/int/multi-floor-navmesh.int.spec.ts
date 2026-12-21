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
import { levelOf } from '@/features/map/lib/levels'
import {
  addFloorConnections,
  LIFT_FLAG,
  liftLandings,
  STAIR_FLAG,
  stairEnds,
} from '@/features/tour-navigation/lib/floor-connections'
import { mapNavigationMeshes } from '@/features/tour-navigation/lib/map-nav-geometry'
import {
  museumNavigationPath,
  museumNavigationRoute,
  museumRouteLength,
} from '@/features/tour-navigation/lib/navigation'
import {
  museumNavMeshOptions,
  wheelchairNavMeshOptions,
} from '@/features/tour-navigation/lib/navmesh-options'
import { createTwoFloorMuseumMap, TWO_FLOOR } from '@/mocks/two-floor-museum.mock'
import { generateMuseumNavMeshesFromSceneRegistry } from '@/features/map/lib/utils'
import { floorAtHeight, museumRooms, roomAt } from '@/features/museums/lib/museum-rooms'
import { buildDirections } from '@/features/tour-navigation/lib/tour-directions'
import { followRoute, nextRide, startRoute } from '@/features/tour-navigation/lib/live-route'
import { Group, Mesh, PlaneGeometry, type Object3D } from 'three'
import { requireMongoDB } from '../helpers/mongodb'
import { navScene, type NavEntry } from './nav-scene'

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
    const { floors = [] } = museumRooms(map.nodes)
    const floorAt = (y: number) => floorAtHeight(floors, y)?.id
    expect(floorAt(ground[1])).toBe('level_two_floor')
    // Halfway up the stair still belongs to the floor the visitor left.
    expect(floorAt(1.9)).toBe('level_two_floor')
    expect(floorAt(upper[1])).toBe('level_two_floor_upper')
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
    const filter = Object.assign(createDefaultQueryFilter(), { excludeFlags: excluded })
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

  it('directs walkers up the stair, then into the room upstairs', () => {
    const rooms = museumRooms(map.nodes)
    expect(rooms.floors!.map(({ name, ordinal }) => [name, ordinal])).toEqual([
      ['Ground floor', 0],
      ['First floor', 1],
    ])
    expect(rooms.rooms.map(({ name, levelId }) => [name, levelId])).toEqual([
      ['Entrance hall', 'level_two_floor'],
      ['Upper gallery', 'level_two_floor_upper'],
    ])
    // Same plan point, two rooms: the floor decides.
    expect(roomAt(rooms.rooms, [8, 2], 'level_two_floor_upper')?.name).toBe('Upper gallery')

    const steps = buildDirections(avoiding(LIFT_FLAG), rooms)
    expect(steps.map((step) => step.kind)).toEqual(['start', 'floor', 'enter', 'arrive'])
    expect(steps[0]).toMatchObject({ kind: 'start', room: 'Entrance hall' })
    expect(steps[1]).toMatchObject({
      kind: 'floor',
      via: 'stairs',
      direction: 'up',
      to: { id: 'level_two_floor_upper', name: 'First floor' },
    })
    expect(steps[2]).toMatchObject({ kind: 'enter', room: 'Upper gallery', turn: 'straight' })
    // Steps follow each other along the route.
    const froms = steps.map((step) => step.from)
    expect([...froms].sort((a, b) => a - b)).toEqual(froms)
  })

  it('directs walkers who avoid stairs to the lift, and back down', () => {
    const rooms = museumRooms(map.nodes)
    const up = buildDirections(avoiding(STAIR_FLAG), rooms)
    expect(up.find((step) => step.kind === 'floor')).toMatchObject({ via: 'lift', direction: 'up' })
    const filter = Object.assign(createDefaultQueryFilter(), { excludeFlags: STAIR_FLAG })
    const down = findPath(pedestrian, upper, ground, [0.5, 0.6, 0.5], filter).path.map(
      ({ position }) => position,
    )
    expect(buildDirections(down, rooms).find((step) => step.kind === 'floor')).toMatchObject({
      via: 'lift',
      direction: 'down',
      to: { name: 'Ground floor' },
    })
  })

  it('follows a route across floors: the line runs past the ride, a visitor upstairs re-plans', () => {
    const route = startRoute(pedestrian, ground, upper)!
    const ride = nextRide(route.points, ground)!
    expect(near(ride.start, TWO_FLOOR.liftLanding)).toBe(true)
    expect(ride.end[1]).toBeCloseTo(upper[1], 1)
    // Still downstairs: navcat's corridor stops at the ride, the line goes on.
    const below = followRoute(pedestrian, route, upper, ground)!
    expect(below.rerouted).toBe(false)
    expect(below.ahead!.at(-1)![1]).toBeCloseTo(upper[1], 1)
    // Arrived upstairs (confirmed): the route goes on from that floor only.
    const above = followRoute(pedestrian, below.route, upper, ride.end)!
    expect(above.rerouted).toBe(true)
    expect(above.ahead!.every(([, y]) => y > 3)).toBe(true)
    expect(nextRide(above.route.points, ride.end)).toBeNull()
  })

  it('labels each ride with the connection navcat took', () => {
    // Wheelchairs ride the lift: one label, on the point where it is boarded.
    const lift = museumNavigationRoute(wheelchair, ground, upper)!
    expect(lift.rides.filter(Boolean)).toEqual(['lift'])
    const boarded = lift.rides.indexOf('lift')
    expect(near(lift.points[boarded]!, TWO_FLOOR.liftLanding)).toBe(true)
    // From the stair's foot to its head on foot, the flight is the way up.
    const foot: Vec3 = [TWO_FLOOR.stairFoot[0], ground[1], TWO_FLOOR.stairFoot[1] + 0.5]
    const head: Vec3 = [TWO_FLOOR.stairHead[0], upper[1], TWO_FLOOR.stairHead[1] + 0.5]
    const stairs = museumNavigationRoute(pedestrian, foot, head)!
    expect(stairs.rides.filter(Boolean)).toEqual(['stairs'])
    expect(stairs.rides).toHaveLength(stairs.points.length)
  })

  it('ranks places by route, not by plan distance', () => {
    // Straight above the visitor is 0 m away in plan, a storey and a walk by route.
    const above: Vec3 = [ground[0], upper[1], ground[2]]
    const across: Vec3 = [14, ground[1], 2]
    const upstairs = museumRouteLength(wheelchair, ground, above)
    expect(upstairs).toBeGreaterThan(museumRouteLength(wheelchair, ground, across))
    // The lift's wait counts on top of its height.
    expect(upstairs).toBeGreaterThan(20 + TWO_FLOOR.storey)
    expect(museumRouteLength(wheelchair, ground, ground)).toBe(0)
    // Out of reach: never the nearest.
    expect(museumRouteLength(wheelchair, ground, [30, 0, 30])).toBe(Number.POSITIVE_INFINITY)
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

describe('the navmeshes the editor saves', { timeout: 120_000 }, () => {
  it('join a mounted two-floor scene by its stair and lift', () => {
    // The scene as Pascal mounts it: each level a group at its storey's
    // height, each slab a flat surface in it. Every other node mounts empty.
    const map = createTwoFloorMuseumMap()
    const entries = Object.fromEntries(
      Object.entries(map.nodes).map(([id, node]) => [
        id,
        { node: node as NavEntry['node'], object: new Group() as Object3D },
      ]),
    )
    const floors = [
      ['level_two_floor', 'slab_two_floor_ground', 0],
      ['level_two_floor_upper', 'slab_two_floor_upper', TWO_FLOOR.storey],
    ] as const
    for (const [levelId, slabId, y] of floors) {
      entries[levelId]!.object.position.y = y
      const slab = new Mesh(new PlaneGeometry(16, 10).rotateX(-Math.PI / 2).translate(8, 0.05, 5))
      entries[slabId]!.object.add(slab)
      entries[levelId]!.object.add(entries[slabId]!.object)
    }
    const meshes = generateMuseumNavMeshesFromSceneRegistry(navScene(entries))!
    expect(museumNavigationPath(meshes.pedestrian, ground, upper)).not.toBeNull()
    const wheelchairPath = museumNavigationPath(meshes.wheelchair, ground, upper)
    expect(wheelchairPath!.some((point) => near(point, TWO_FLOOR.liftLanding))).toBe(true)
    // The stair's footprint stands as an obstacle: no route runs under it.
    const under: Vec3 = [1.5, 0.05, 4.8]
    expect(museumNavigationPath(meshes.pedestrian, ground, under)).toBeNull()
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
