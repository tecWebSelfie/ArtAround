import {
  ElevatorNode,
  LevelNode,
  SlabNode,
  StairNode,
  StairSegmentNode,
  WallNode,
  ZoneNode,
} from '@pascal-app/core'
import { createMuseumMap } from './museum.mock'

/**
 * The two-floor prototype museum: the smallest map with every piece of
 * vertical circulation multi-floor navigation has to handle, used by the
 * specs that prove the navmeshes join the floors before any app code reads
 * them.
 *
 * 16 × 10 m, two storeys 3.8 m high (`level` 0 and 1). A straight stair runs
 * up the west side, from z 1.2 to 8.4, cutting the floor above
 * (`slabOpeningMode: 'destination'`); a lift on the east side serves both
 * floors, its doors facing south. Walkers can take either; wheelchairs only
 * the lift.
 */
export const TWO_FLOOR = {
  storey: 3.8,
  /** Where a visitor stands on each floor, away from the stair and the lift. */
  groundSpot: [8, 0.05, 2],
  upperSpot: [8, 3.85, 2],
  /** The lift's landings (in front of its doors), ground and first floor. */
  liftLanding: [13, 4.49] as const,
  /** Half a metre before the default flight's first step and past its last. */
  stairFoot: [1.5, 0.7] as const,
  stairHead: [1.5, 8.9] as const,
}

export function createTwoFloorMuseumMap({ risers = 24 }: { risers?: number } = {}) {
  const map = createMuseumMap('two-floor', { width: 16, depth: 10 })
  const nodes = map.nodes as Record<string, unknown>
  const ground = LevelNode.parse(
    Object.values(nodes).find((node) => (node as { type?: string }).type === 'level'),
  )
  const building = nodes[ground.parentId!] as { id: string; children: string[] }
  const footprint: [number, number][] = [
    [0, 0],
    [16, 0],
    [16, 10],
    [0, 10],
  ]

  const upper = LevelNode.parse({
    id: 'level_two_floor_upper',
    name: 'First floor',
    parentId: building.id,
    level: 1,
    height: TWO_FLOOR.storey,
  })
  ground.height = TWO_FLOOR.storey
  ground.name = 'Ground floor'

  const groundSlab = SlabNode.parse({
    id: 'slab_two_floor_ground',
    parentId: ground.id,
    polygon: footprint,
  })
  const upperSlab = SlabNode.parse({
    id: 'slab_two_floor_upper',
    parentId: upper.id,
    polygon: footprint,
  })
  // The first floor's shell, as the ground floor's (`createMuseumMap`).
  const upperWalls = footprint.map((start, index) =>
    WallNode.parse({
      id: `wall_two_floor_upper_${index + 1}`,
      parentId: upper.id,
      start,
      end: footprint[(index + 1) % footprint.length],
    }),
  )

  // A straight flight, 0.30 m going: 24 risers of 15.8 cm by default.
  const flight = StairSegmentNode.parse({
    id: 'sseg_two_floor_main',
    parentId: 'stair_two_floor_main',
    segmentType: 'stair',
    width: 1.4,
    length: risers * 0.3,
    height: TWO_FLOOR.storey,
    stepCount: risers,
    attachmentSide: 'front',
  })
  const stair = StairNode.parse({
    id: 'stair_two_floor_main',
    name: 'Main stair',
    parentId: ground.id,
    position: [1.5, 0, 1.2],
    rotation: 0,
    stairType: 'straight',
    fromLevelId: ground.id,
    toLevelId: upper.id,
    slabOpeningMode: 'destination',
    uniformRisers: true,
    width: 1.4,
    stepCount: risers,
    children: [flight.id],
  })
  const lift = ElevatorNode.parse({
    id: 'elevator_two_floor_main',
    name: 'Lift',
    parentId: building.id,
    position: [13, 0, 6],
    rotation: 0,
    fromLevelId: ground.id,
    toLevelId: upper.id,
  })

  // One room per floor, the same plan polygon: directions must tell them apart
  // by floor.
  const hall = ZoneNode.parse({
    id: 'zone_two_floor_hall',
    name: 'Entrance hall',
    parentId: ground.id,
    polygon: footprint,
  })
  const gallery = ZoneNode.parse({
    id: 'zone_two_floor_gallery',
    name: 'Upper gallery',
    parentId: upper.id,
    polygon: footprint,
  })

  ground.children = [...ground.children, groundSlab.id, stair.id, hall.id] as typeof ground.children
  upper.children = [
    upperSlab.id,
    ...upperWalls.map(({ id }) => id),
    gallery.id,
  ] as typeof upper.children
  building.children = [...building.children, upper.id, lift.id]
  const added = [ground, upper, groundSlab, upperSlab, ...upperWalls, flight, stair, lift]
  for (const node of [...added, hall, gallery]) {
    nodes[node.id] = node
  }
  return map
}
