import {
  BlockNode,
  BuildingNode,
  DoorNode,
  ElevatorNode,
  ItemNode,
  LevelNode,
  SceneMaterial,
  SiteNode,
  SlabNode,
  StairNode,
  StairSegmentNode,
  WallNode,
  WindowNode,
  ZoneNode,
  createBoxBlockTopology,
  type AnyNodeId,
  type ParsedBuildJson,
} from '@pascal-app/core'
import { generateSoloNavMesh } from 'navcat/blocks'
import { getPositionsAndIndices } from 'navcat/three'
import { ExitEntranceNode } from '../src/features/map-editor/museum-plugin/exit-entrance-node'
import {
  ServiceNode,
  type ServiceType,
} from '../src/features/map-editor/museum-plugin/service-node'
import { addFloorConnections } from '../src/features/tour-navigation/lib/floor-connections'
import { levelElevations } from '../src/features/map/lib/levels'
import { mapNavigationMeshes } from '../src/features/tour-navigation/lib/map-nav-geometry'
import {
  museumNavMeshOptions,
  wheelchairNavMeshOptions,
} from '../src/features/tour-navigation/lib/navmesh-options'
import { placeableObjectAsset } from '../src/features/object-models/lib/object-assets'

/**
 * Kit for the seed's museum maps (`reports/Guida Fase 2 builder mappe.md`):
 * the helpers of `createRealisticMuseumMap` made floor-aware, plus stairs and
 * lifts, and the one function that turns a map into both visitor navmeshes.
 *
 * A map is built level by level: every helper takes the `LevelNode` its node
 * belongs to, and coordinates stay level-local (a child of a floor has y = 0
 * on its slab); Pascal stacks the floors by ordinal and `height`. Ids are
 * stable and readable (`${type}_${museumKey}_${name}`) because tours, QR codes
 * and the protected seed's fingerprint lean on them: never rename a node of a
 * map that is already seeded, and give rooms unique numbers across the whole
 * museum.
 *
 * The seed builders live next to this kit, not in `src/mocks`: these are
 * production data. `createRealisticMuseumMap` stays frozen as the test fixture
 * and the "v1" fingerprint base.
 */

type Point = [number, number]
type DoorState = 'opening' | 'open' | 'closed'

const slug = (name: string) =>
  name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_|_$/g, '')

/** A plan rectangle `[x, z, width, depth]` as its four corners. */
const rectangle = (x: number, z: number, width: number, depth: number): Point[] => [
  [x, z],
  [x + width, z],
  [x + width, z + depth],
  [x, z + depth],
]

export function museumMapKit(
  key: string,
  {
    site: sitePolygon = [
      [-5, -5],
      [35, -5],
      [35, 35],
      [-5, 35],
    ],
  }: { site?: Point[] } = {},
) {
  const siteId = `site_${key}`
  const buildingId = `building_${key}`
  const nodes: Record<string, { id: string }> = {}
  const materials: Record<string, SceneMaterial> = {}
  // Levels in creation order; their stack (ordinal, height) is Pascal's.
  const levels: LevelNode[] = []

  /** Registers a node, refusing a duplicate id (two rooms with the same number). */
  function add<T extends { id: string }>(node: T): T {
    if (nodes[node.id]) throw new Error(`Duplicate map node id: ${node.id}`)
    nodes[node.id] = node
    return node
  }

  function material(name: string, color: string, glass = false) {
    const id = `mat_${key}_${slug(name)}`
    materials[id] = SceneMaterial.parse({
      id,
      name,
      material: {
        preset: 'custom',
        properties: {
          color,
          roughness: glass ? 0.15 : 0.7,
          transparent: glass,
          opacity: glass ? 0.3 : 1,
        },
      },
    })
    return `scene:${id}`
  }

  // The mock museum's palette, so seed maps look like the app's own examples.
  const palette = {
    wall: material('Intonaco avorio', '#eee8dd'),
    stone: material('Pietra chiara', '#d8cebb'),
    wood: material('Rovere', '#9e714b'),
    dark: material('Metallo antracite', '#343b3e'),
    glass: material('Vetro delle vetrine', '#b4d7df', true),
    garden: material('Verde della corte', '#6f8c67'),
    blue: material('Sala pittura', '#a6bac5'),
    rose: material('Sala moderna', '#c7a397'),
    ochre: material('Sala archeologia', '#c8b694'),
    bronze: material('Scultura in bronzo', '#8c7850'),
  }

  const site = add(
    SiteNode.parse({
      id: siteId,
      name: 'Lotto del museo',
      children: [buildingId],
      polygon: { type: 'polygon', points: sitePolygon },
    }),
  )
  const building = add(
    BuildingNode.parse({
      id: buildingId,
      name: `Museo ${key}`,
      parentId: site.id,
      children: [],
    }),
  )

  /**
   * A storey: `ordinal` is Pascal's `level` (may be negative, e.g. −1 for a
   * basement) and `height` the floor-to-floor distance, 3.8 m when absent.
   */
  function level(name: string, ordinal: number, height = 3.8) {
    const node = add(
      LevelNode.parse({
        id: `level_${key}_${slug(name)}`,
        name,
        parentId: building.id,
        level: ordinal,
        height,
        children: [],
      }),
    )
    levels.push(node)
    building.children = [...building.children, node.id] as typeof building.children
    return node
  }

  /** World floor height of a level in the stack built so far. */
  function baseY(level: LevelNode) {
    return levelElevations(nodes).get(level.id)?.baseY ?? 0
  }

  function wall(
    level: LevelNode,
    name: string,
    start: Point,
    end: Point,
    {
      exterior = false,
      height = level.height ?? 3.4,
    }: { exterior?: boolean; height?: number } = {},
  ) {
    const node = add(
      WallNode.parse({
        id: `wall_${key}_${slug(name)}`,
        name,
        parentId: level.id,
        start,
        end,
        height,
        thickness: exterior ? 0.3 : 0.18,
        slots: { interior: palette.wall, exterior: palette.wall },
      }),
    )
    level.children = [...level.children, node.id] as typeof level.children
    return node
  }

  /**
   * A passage in `host`: a leafless `opening`, or a door stored `open` or
   * `closed`. The stored state is what the app shows and routes by (a closed
   * door is an obstacle), so doors visitors walk through are stored open,
   * leaves swung back (`swingAngle` 90°, as Pascal's editor sets them).
   */
  function door(
    host: WallNode,
    along: number,
    name: string,
    width = 1.6,
    state: DoorState = 'opening',
  ) {
    const node = add(
      DoorNode.parse({
        id: `door_${key}_${slug(name)}`,
        name,
        parentId: host.id,
        wallId: host.id,
        position: [along, 1.2, 0],
        width,
        height: 2.4,
        openingKind: state === 'opening' ? 'opening' : 'door',
        swingAngle: state === 'open' ? Math.PI / 2 : 0,
        doorType: width > 1.2 ? 'double' : 'hinged',
        leafCount: width > 1.2 ? 2 : 1,
        threshold: false,
        slots: { panel: palette.wood, glass: palette.glass },
      }),
    )
    host.children.push(node.id)
    return node
  }

  function window(host: WallNode, along: number, name: string, width = 1.8) {
    const node = add(
      WindowNode.parse({
        id: `window_${key}_${slug(name)}`,
        name,
        parentId: host.id,
        wallId: host.id,
        position: [along, 2, 0],
        width,
        height: 1.6,
        slots: { frame: palette.dark, glass: palette.glass },
      }),
    )
    host.children.push(node.id)
    return node
  }

  /** A box at `[x, y, z]` of `[width, height, depth]` metres. */
  function block(
    level: LevelNode,
    name: string,
    [x, y, z]: [number, number, number],
    [width, height, depth]: [number, number, number],
    finish: string,
  ) {
    const node = add(
      BlockNode.parse({
        id: `block_${key}_${slug(name)}`,
        name,
        parentId: level.id,
        position: [x, y, z],
        topology: createBoxBlockTopology(width, height, depth),
        slots: { body: finish },
      }),
    )
    level.children = [...level.children, node.id] as typeof level.children
    return node
  }

  /**
   * A room's floor plan and its slab: `[x, z, width, depth]` metres from the
   * corner, on `level`. `number` must be unique across the museum (it names
   * both nodes). `elevation` lifts the floor above the level's slab (a room up
   * a few steps); it defaults to Pascal's 5 cm finish.
   */
  function room(
    level: LevelNode,
    name: string,
    number: string,
    [x, z, width, depth]: [number, number, number, number],
    finish: string,
    { elevation = 0.05, holes = [] }: { elevation?: number; holes?: Point[][] } = {},
  ) {
    const zone = add(
      ZoneNode.parse({
        id: `zone_${key}_${number}`,
        name,
        parentId: level.id,
        polygon: rectangle(x, z, width, depth),
        spaceRole: 'room',
        roomNumber: number,
        ceilingHeight: level.height ?? 3.4,
        floorFinish: 'Pavimento museale',
        wallFinish: 'Intonaco avorio',
      }),
    )
    const slab = add(
      SlabNode.parse({
        id: `slab_${key}_${number}`,
        name: `Pavimento — ${name}`,
        parentId: level.id,
        // The room's exact outline, not inset: adjacent rooms' slabs must meet
        // under their shared wall, or a 20 cm gap would cut the navmesh at
        // every doorway.
        polygon: rectangle(x, z, width, depth),
        holes,
        elevation,
        thickness: 0.05,
        slots: { surface: finish },
      }),
    )
    level.children = [...level.children, zone.id, slab.id] as typeof level.children
    return { zone, slab }
  }

  /** A bare floor slab on `level` (a porch, an outside landing), no room. */
  function slab(
    level: LevelNode,
    name: string,
    polygon: Point[],
    { elevation = 0.05, finish = palette.stone }: { elevation?: number; finish?: string } = {},
  ) {
    const node = add(
      SlabNode.parse({
        id: `slab_${key}_${slug(name)}`,
        name,
        parentId: level.id,
        polygon,
        elevation,
        thickness: 0.05,
        slots: { surface: finish },
      }),
    )
    level.children = [...level.children, node.id] as typeof level.children
    return node
  }

  function service(
    level: LevelNode,
    name: string,
    service: ServiceType,
    position: [number, number, number],
  ) {
    const node = add(
      ServiceNode.parse({
        parentId: level.id,
        id: `service_${key}_${slug(name)}`,
        name,
        service,
        position,
        placed: true,
      }),
    )
    level.children = [...level.children, node.id] as typeof level.children
    return node
  }

  /**
   * An entrance (`direction: 'entrance'`) or exit marker on `level`. `id`
   * overrides the name-derived id: tours reference `exitEntrance_<key>_main`,
   * so a seeded entrance keeps that id when its name changes.
   */
  function entrance(
    level: LevelNode,
    name: string,
    position: [number, number, number],
    {
      direction = 'entrance',
      id = `exitEntrance_${key}_${slug(name)}`,
    }: { direction?: 'entrance' | 'exit'; id?: string } = {},
  ) {
    const node = add(
      ExitEntranceNode.parse({
        parentId: level.id,
        id,
        name,
        position,
        direction,
        placed: true,
      }),
    )
    level.children = [...level.children, node.id] as typeof level.children
    return node
  }

  /**
   * A straight flight from `from` to `to`, 0.5 m clear before its first step
   * and after its last (the off-mesh connections attach there). The lower slab
   * is cut where the flight arrives (`slabOpeningMode: 'destination'`), as
   * Pascal's client does. Risers are `height / stepCount`: the seed keeps them
   * under 16.5 cm though, as a connection, the flight's numbers don't matter
   * to navcat.
   */
  function stair({
    from,
    to,
    name,
    position,
    rotation = 0,
    width = 1.4,
    stepCount = 24,
    going = 0.3,
  }: {
    from: LevelNode
    to: LevelNode
    name: string
    position: [number, number, number]
    rotation?: number
    width?: number
    stepCount?: number
    going?: number
  }) {
    const id = `stair_${key}_${slug(name)}`
    const flight = add(
      StairSegmentNode.parse({
        id: `sseg_${key}_${slug(name)}`,
        parentId: id,
        segmentType: 'stair',
        width,
        length: stepCount * going,
        height: Math.abs(baseY(to) - baseY(from)),
        stepCount,
        attachmentSide: 'front',
      }),
    )
    const node = add(
      StairNode.parse({
        id,
        name,
        parentId: from.id,
        position,
        rotation,
        stairType: 'straight',
        fromLevelId: from.id,
        toLevelId: to.id,
        slabOpeningMode: 'destination',
        uniformRisers: true,
        width,
        stepCount,
        children: [flight.id],
      }),
    )
    from.children = [...from.children, node.id] as typeof from.children
    return node
  }

  /**
   * A lift serving every floor from `from` to `to` (inclusive): Pascal's
   * elevator node is a child of the building, its doors on the local −Z face,
   * so keep that side clear on every served floor (the landing is there).
   */
  function lift({
    from,
    to,
    name,
    position,
    rotation = 0,
  }: {
    from: LevelNode
    to: LevelNode
    name: string
    position: [number, number, number]
    rotation?: number
  }) {
    const node = add(
      ElevatorNode.parse({
        id: `elevator_${key}_${slug(name)}`,
        name,
        parentId: building.id,
        position,
        rotation,
        fromLevelId: from.id,
        toLevelId: to.id,
      }),
    )
    building.children = [...building.children, node.id] as typeof building.children
    return node
  }

  /**
   * The map as the seed saves it. Marker nodes (services, entrances) are not
   * part of Pascal's node union but live in the same record, as in the editor.
   */
  function map(): ParsedBuildJson {
    return {
      nodes: nodes as ParsedBuildJson['nodes'],
      rootNodeIds: [site.id],
      materials,
      installedPlugins: ['artaround:museum-plugin'],
    }
  }

  return {
    key,
    site,
    building,
    levels,
    palette,
    material,
    add,
    level,
    baseY,
    wall,
    door,
    window,
    block,
    room,
    slab,
    service,
    entrance,
    stair,
    lift,
    map,
  }
}

export type MuseumMapKit = ReturnType<typeof museumMapKit>

/**
 * Stands the seed's works on a kit map at the spots its builder reserved, one
 * item per work under its floor: `museums.objects` is derived from these items
 * when the museum is saved (`syncMuseumObjects`). Ids are stable
 * (`item_<key>_<work>`) so the protected seed's fingerprint can judge them.
 */
export function placeWorkItems(
  map: ParsedBuildJson,
  levels: Record<string, LevelNode>,
  spots: Record<string, { level: string; position: [number, number] }>,
  works: { key: string; id: string; name: string }[],
  key: string,
) {
  for (const work of works) {
    const spot = spots[work.key]
    if (!spot) throw new Error(`No spot for "${work.key}" on ${key}`)
    const level = levels[spot.level]
    if (!level) throw new Error(`Unknown floor "${spot.level}" for "${work.key}" on ${key}`)
    const item = ItemNode.parse({
      id: `item_${slug(key)}_${slug(work.key)}`,
      parentId: level.id,
      position: [spot.position[0], 0, spot.position[1]],
      // Catalog works have no Mint model yet: the default standee, as the
      // editor places it (`upgradeDefaultModelNode` swaps the real one later).
      asset: placeableObjectAsset({ id: work.id, name: work.name }),
    })
    ;(map.nodes as Record<string, unknown>)[item.id] = item
    level.children = [...level.children, item.id] as typeof level.children
  }
  return map
}

/**
 * Both visitor navmeshes of a saved map, with their floor connections: the
 * seed's single path (`reports/Guida Fase 2 builder mappe.md`, step 1). The
 * walking mesh gets stairs and lifts, the wheelchair mesh only lifts (stairs
 * are never walkable geometry: `floor-connections.ts`).
 */
export function generateMapNavMeshes(map: ParsedBuildJson) {
  const meshes = mapNavigationMeshes(map.nodes)
  const [positions, indices] = getPositionsAndIndices(meshes)
  for (const mesh of meshes) mesh.geometry.dispose()
  const pedestrian = generateSoloNavMesh({ positions, indices }, museumNavMeshOptions).navMesh
  const wheelchair = generateSoloNavMesh({ positions, indices }, wheelchairNavMeshOptions).navMesh
  return {
    pedestrian,
    wheelchair,
    connections: {
      pedestrian: addFloorConnections(pedestrian, map.nodes),
      wheelchair: addFloorConnections(wheelchair, map.nodes, { stairs: false }),
    },
  }
}
