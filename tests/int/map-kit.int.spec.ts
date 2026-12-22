import {
  createDefaultQueryFilter,
  findPath,
  FindPathResultFlags,
  type NavMesh,
  type Vec3,
} from 'navcat'
import { describe, expect, it } from 'vitest'
import { levelOf } from '@/features/map/lib/levels'
import {
  LIFT_FLAG,
  liftLandings,
  STAIR_FLAG,
  stairEnds,
} from '@/features/tour-navigation/lib/floor-connections'
import { museumNavigationPath } from '@/features/tour-navigation/lib/navigation'
import { generateMapNavMeshes, museumMapKit } from '../../scripts/map-kit'

/**
 * The seed map kit (`scripts/map-kit.ts`): a two-floor museum built with its
 * helpers produces both visitor navmeshes joined between floors -- walkers by
 * stair or lift, wheelchairs by lift only -- the guarantee
 * `multi-floor-navmesh.int.spec.ts` makes for the prototype fixture. This is
 * the completion criterion of step 1 in `reports/Guida Fase 2 builder mappe.md`.
 */

const GROUND: Vec3 = [8, 0.05, 2]
const UPPER: Vec3 = [8, 3.85, 2]

const near = (path: Vec3[], [x, , z]: Vec3) =>
  path.some(([px, , pz]) => Math.hypot(px - x, pz - z) < 0.6)

function twoFloorMuseum() {
  const kit = museumMapKit('kit')
  const ground = kit.level('Ground floor', 0, 3.8)
  const upper = kit.level('First floor', 1, 3.8)
  const footprint: [number, number][] = [
    [0, 0],
    [16, 0],
    [16, 10],
    [0, 10],
  ]
  for (const [level, name, number] of [
    [ground, 'Ground', 'G1'],
    [upper, 'Upper', 'U1'],
  ] as const) {
    kit.room(level, `Hall ${name}`, number, [0, 0, 16, 10], kit.palette.stone)
    footprint.forEach((start, index) =>
      kit.wall(level, `Wall ${name} ${index + 1}`, start, footprint[(index + 1) % 4]!, {
        exterior: true,
      }),
    )
  }
  kit.stair({ from: ground, to: upper, name: 'Main stair', position: [1.5, 0, 1.2] })
  kit.lift({ from: ground, to: upper, name: 'Lift', position: [13, 0, 6] })
  kit.service(upper, 'Cafe', 'food', [15, 0, 9])
  return kit
}

describe('the seed map kit', { timeout: 120_000 }, () => {
  const kit = twoFloorMuseum()
  const map = kit.map()

  it('stacks floors by ordinal and keeps children level-local', () => {
    expect(kit.levels.map(({ id, level }) => [id, level])).toEqual([
      ['level_kit_ground_floor', 0],
      ['level_kit_first_floor', 1],
    ])
    expect(kit.baseY(kit.levels[1]!)).toBe(3.8)
    expect(levelOf(map.nodes, 'stair_kit_main_stair')).toBe('level_kit_ground_floor')
    expect(levelOf(map.nodes, 'service_kit_cafe')).toBe('level_kit_first_floor')
  })

  const meshes = generateMapNavMeshes(map)

  it('joins the floors in both meshes, stairs only for walkers', () => {
    expect(meshes.connections).toEqual({
      pedestrian: { lifts: 1, stairs: 1 },
      wheelchair: { lifts: 1, stairs: 0 },
    })
  })

  /** A route from the ground to the first floor that leaves out `excluded` connections. */
  const avoiding = (mesh: NavMesh, excluded: number) => {
    const filter = Object.assign(createDefaultQueryFilter(), { excludeFlags: excluded })
    const result = findPath(mesh, GROUND, UPPER, [0.5, 0.6, 0.5], filter)
    expect(result.flags & FindPathResultFlags.COMPLETE_PATH).toBeTruthy()
    return result.path.map(({ position }) => position)
  }

  it('walks upstairs by lift or stair', () => {
    const path = museumNavigationPath(meshes.pedestrian, GROUND, UPPER)
    expect(path).not.toBeNull()
    expect(path!.at(-1)![1]).toBeCloseTo(UPPER[1], 1)
  })

  it('lets walkers who avoid the lift up the stair', () => {
    const path = avoiding(meshes.pedestrian, LIFT_FLAG)
    const [{ foot, head }] = stairEnds(map.nodes) as [ReturnType<typeof stairEnds>[number]]
    expect(near(path, foot.position)).toBe(true)
    expect(near(path, head.position)).toBe(true)
  })

  it('lets walkers who avoid stairs up by lift', () => {
    const path = avoiding(meshes.pedestrian, STAIR_FLAG)
    const [{ landings }] = liftLandings(map.nodes) as [ReturnType<typeof liftLandings>[number]]
    for (const { position } of landings) expect(near(path, position)).toBe(true)
  })

  it('takes wheelchairs upstairs by lift only', () => {
    const path = museumNavigationPath(meshes.wheelchair, GROUND, UPPER)
    expect(path).not.toBeNull()
    const [{ landings }] = liftLandings(map.nodes) as [ReturnType<typeof liftLandings>[number]]
    for (const { position } of landings) expect(near(path!, position)).toBe(true)
  })
})

describe('lift landings of an older map', () => {
  it('follow the building when the lift hangs under a level', () => {
    const map = twoFloorMuseum().map()
    // Older saves attach elevators to a level (Pascal's `getBuildingLevels`):
    // the landings must still move with the building that level is in.
    const moved = structuredClone(map)
    const nodes = moved.nodes as Record<string, Record<string, unknown>>
    const lift = Object.values(nodes).find((node) => node.type === 'elevator')!
    const building = Object.values(nodes).find((node) => node.type === 'building')!
    const level = Object.values(nodes).find((node) => node.type === 'level')!
    lift.parentId = level.id
    building.position = [10, 0, 0]
    const [before] = liftLandings(map.nodes) as [ReturnType<typeof liftLandings>[number]]
    const [after] = liftLandings(moved.nodes) as [ReturnType<typeof liftLandings>[number]]
    expect(after.landings[0]!.position[0]).toBeCloseTo(before.landings[0]!.position[0] + 10)
  })
})

// A director can close a stop of a lift to the public in Pascal's elevator
// panel (`disabledLevelIds`) or keep it for staff (`serviceOnlyLevelIds`),
// and Pascal's own dispatch honours both. Regression: the navmeshes still
// joined every floor in the lift's range, routing visitors to a stop the
// cab won't make for them.
describe('lift stops closed to visitors', () => {
  const withStops = (key: 'disabledLevelIds' | 'serviceOnlyLevelIds') => {
    const map = structuredClone(twoFloorMuseum().map())
    const nodes = map.nodes as Record<string, Record<string, unknown>>
    const lift = Object.values(nodes).find((node) => node.type === 'elevator')!
    const [, upper] = (liftLandings(map.nodes)[0]?.landings ?? []).map(({ levelId }) => levelId)
    lift[key] = [upper]
    return { nodes: map.nodes, upper }
  }

  it('are no landing: a lift left with one public stop joins no floors', () => {
    for (const key of ['disabledLevelIds', 'serviceOnlyLevelIds'] as const) {
      const { nodes, upper } = withStops(key)
      expect(upper).toBeTruthy()
      expect(liftLandings(nodes)).toEqual([])
    }
  })
})
