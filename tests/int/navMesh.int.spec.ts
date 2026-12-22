import { BoxGeometry, Group, Mesh, MeshBasicMaterial, PlaneGeometry } from 'three'
import { describe, expect, it, vi } from 'vitest'
import { collectNavGeometry } from '@/features/tour-navigation/lib/nav-geometry'
import { must } from '@/lib/must'
import {
  generateMuseumNavMeshesFromSceneRegistry,
  generateNavMeshFromSceneRegistry,
} from '@/features/map/lib/utils'
import {
  museumNavigationPath,
  objectNavigationPoint,
} from '@/features/tour-navigation/lib/navigation'
import { navScene, nodeOf } from './nav-scene'

const floorMesh = (size = 10) => new Mesh(new PlaneGeometry(size, size).rotateX(-Math.PI / 2))
const floorScene = () => navScene({ slab_floor: nodeOf('slab', floorMesh()) })

// Navmesh generation is CPU-bound: next to the other specs on a 4-vCPU CI
// runner, with V8 coverage on, one took over Vitest's 5 s default.
describe('navigation geometry used when saving a museum', { timeout: 20_000 }, () => {
  it('routes a 10 degree ramp for walkers but excludes it for wheelchairs', () => {
    const ramp = new Mesh(new PlaneGeometry(2, 2).rotateX(-Math.PI / 2 + Math.atan(0.1)))
    const profiles = generateMuseumNavMeshesFromSceneRegistry(
      navScene({ slab_ramp: nodeOf('slab', ramp) }),
    )!
    expect(
      museumNavigationPath(profiles.pedestrian, [0, 0.05, -0.5], [0, -0.05, 0.5]),
    ).not.toBeNull()
    expect(museumNavigationPath(profiles.wheelchair, [0, 0.05, -0.5], [0, -0.05, 0.5])).toBeNull()
    ramp.geometry.dispose()
  })
  it('uses the saved navmesh and world transforms for a confirmed object position', () => {
    const mesh = generateNavMeshFromSceneRegistry(floorScene())!
    const exhibit = new Group()
    exhibit.position.set(2, 0, -1)
    const object = new Mesh(new BoxGeometry(1, 2, 1))
    object.position.y = 1
    exhibit.add(object)
    const point = objectNavigationPoint(mesh, object)!
    expect(point[0]).toBeCloseTo(2)
    expect(point[2]).toBeCloseTo(-1)
    expect(point[1]).toBeLessThan(0.6)
    expect(museumNavigationPath(mesh, point, [-2, 0, 2])?.length).toBeGreaterThan(1)
    object.geometry.dispose()
  })

  it('leads to the floor beside a work standing on a bench, not onto the seat', () => {
    // Regression: a work placed over a bench snapped to the seat, an island of
    // the navmesh half a metre up, so its tour stop had no route at all.
    const seat = new Mesh(new PlaneGeometry(2.6, 1.6).rotateX(-Math.PI / 2))
    seat.position.set(2, 0.5, 0)
    const mesh = generateNavMeshFromSceneRegistry(
      navScene({ slab_floor: nodeOf('slab', floorMesh()), slab_seat: nodeOf('slab', seat) }),
    )!
    const work = new Mesh(new BoxGeometry(1, 2, 1))
    work.position.set(2, 1, 0)
    const point = objectNavigationPoint(mesh, work)!
    expect(point[1]).toBeLessThan(0.3)
    expect(museumNavigationPath(mesh, [-3, 0, 0], point)?.length).toBeGreaterThan(1)
    seat.geometry.dispose()
    work.geometry.dispose()
  })

  it('does not present a partial path between disconnected floors as a complete route', () => {
    const otherFloor = new Mesh(new PlaneGeometry(10, 10).rotateX(-Math.PI / 2))
    otherFloor.position.x = 20
    const mesh = generateNavMeshFromSceneRegistry(
      navScene({ slab_a: nodeOf('slab', floorMesh()), slab_b: nodeOf('slab', otherFloor) }),
    )!
    expect(museumNavigationPath(mesh, [0, 0, 0], [20, 0, 0])).toBeNull()
    otherFloor.geometry.dispose()
  })

  it('generates only navigation surfaces', () => {
    // The 2 km site ground and a ceiling are in the scene but not in the
    // navigation geometry, or every wall would stand on a walkable plane.
    const siteGround = new Mesh(new PlaneGeometry(2000, 2000).rotateX(-Math.PI / 2))
    const ceiling = new Mesh(new PlaneGeometry(40, 40).rotateX(Math.PI / 2).translate(0, 3, 0))
    const started = performance.now()
    const navMesh = generateNavMeshFromSceneRegistry(
      navScene({
        slab_floor: nodeOf('slab', floorMesh()),
        site_ground: nodeOf('site', siteGround),
        ceiling_roof: nodeOf('ceiling', ceiling),
      }),
    )
    console.info(`10m navigation surface generated in ${Math.round(performance.now() - started)}ms`)

    expect(Object.values(navMesh!.tiles)).toHaveLength(1)
    const tile = must(Object.values(navMesh!.tiles)[0])
    expect(tile.polys.length).toBeGreaterThan(0)
    expect(tile.bounds[0]).toBeGreaterThanOrEqual(-5.2)
    expect(tile.bounds[3]).toBeLessThanOrEqual(5.2)
    expect(JSON.parse(JSON.stringify(navMesh))).toEqual(navMesh)
    siteGround.geometry.dispose()
    ceiling.geometry.dispose()
  })

  it('handles empty scenes', () => {
    expect(generateNavMeshFromSceneRegistry(navScene({}))).toBeNull()
    // Nodes of no navigation kind leave nothing to walk on either.
    expect(
      generateNavMeshFromSceneRegistry(navScene({ site_only: nodeOf('site', floorMesh()) })),
    ).toBeNull()
  })

  it('reads the mounted scene when no scene is given', () => {
    // Nothing is mounted in this spec: the registries are empty.
    expect(generateNavMeshFromSceneRegistry()).toBeNull()
  })
})

describe('which meshes of a node count as navigation geometry', () => {
  it('leaves out helper meshes, hidden subtrees, hidden nodes and procedural moving parts', () => {
    const material = new MeshBasicMaterial()
    const hiddenMaterial = new MeshBasicMaterial({ visible: false })
    const mesh = (name = '', mat = material) =>
      Object.assign(new Mesh(new BoxGeometry(), mat), { name })

    const kept = mesh('wall-shell')
    const slab = nodeOf(
      'slab',
      kept,
      mesh('cutout'),
      mesh('collision-mesh'),
      mesh('', hiddenMaterial),
    )
    const hiddenGroup = new Group()
    hiddenGroup.visible = false
    hiddenGroup.add(mesh())
    slab.object.add(hiddenGroup)
    // An idle joint tree: the merged rest pose and the moving parts are
    // skipped, its (hidden) split group is the one that counts.
    const rest = Object.assign(new Group(), { userData: { pascalProceduralRest: true } })
    rest.add(mesh())
    const motion = Object.assign(new Group(), { userData: { proceduralMotion: true } })
    motion.add(mesh())
    const split = Object.assign(new Group(), { userData: { pascalProceduralSplit: true } })
    split.visible = false
    const splitMesh = mesh('static-part')
    split.add(splitMesh)
    slab.object.add(rest, motion, split)

    const hiddenNode = nodeOf('slab', mesh())
    hiddenNode.node.visible = false
    const underHidden = nodeOf('slab', mesh())
    const hiddenParent = new Group()
    hiddenParent.visible = false
    hiddenParent.add(underHidden.object)

    const { meshes, dispose } = collectNavGeometry(
      navScene({
        slab_a: slab,
        slab_hidden: hiddenNode,
        slab_under_hidden: underHidden,
        elevator_a: nodeOf('elevator', mesh()),
        ceiling_a: nodeOf('ceiling', mesh()),
        window_hole: {
          ...nodeOf('window', mesh()),
          node: { type: 'window', openingKind: 'opening' },
        },
        window_glass: {
          ...nodeOf('window', mesh('pane')),
          node: { type: 'window', openingKind: 'window' },
        },
      } as never),
    )
    expect(meshes.map((m) => m.name).sort()).toEqual(['pane', 'static-part', 'wall-shell'])
    dispose()
  })

  it('keeps a wall the editor hides with an invisible material (cutaway), but not other hidden meshes', () => {
    const hidden = new MeshBasicMaterial({ visible: false })
    const wall = new Mesh(new BoxGeometry(), hidden)
    const slabHidden = new Mesh(new BoxGeometry(), hidden)
    const { meshes } = collectNavGeometry(
      navScene({ wall_a: nodeOf('wall', wall), slab_a: nodeOf('slab', slabHidden) }),
    )
    expect(meshes).toEqual([wall])
  })

  it("keeps a hidden wall's own meshes, not the hidden meshes of an uncollected door inside it", () => {
    // Regression: the wall's material exception reached into a bare-opening
    // door mounted in the wall, whose material-hidden leaf then blocked the gap.
    const hidden = new MeshBasicMaterial({ visible: false })
    const wallMesh = new Mesh(new BoxGeometry(), hidden)
    const wall = nodeOf('wall', wallMesh)
    const hiddenLeaf = new Mesh(new BoxGeometry(), hidden)
    const opening = nodeOf('door', hiddenLeaf)
    opening.node = { type: 'door', openingKind: 'opening', segments: [] }
    wall.object.add(opening.object)
    const { meshes } = collectNavGeometry(navScene({ wall_a: wall, door_a: opening }))
    expect(meshes).toEqual([wallMesh])
  })

  it('adds no box for a closed door missing its sizes', () => {
    // Regression: `NaN <= 0` is false, so a door without `frameThickness`
    // pushed a NaN-sized leaf into the navmesh input.
    const door = nodeOf('door')
    door.node = {
      type: 'door',
      openingKind: 'door',
      segments: [{ type: 'panel' }],
      swingAngle: 0,
      width: 1,
      height: 2.1,
    }
    const { meshes } = collectNavGeometry(navScene({ door_a: door }))
    expect(meshes).toEqual([])
  })

  it('collects a child node once, with its own node, not with its parent', () => {
    // A work standing on the slab is registered as a node of its own inside
    // the slab's group: it is a navigation obstacle of its own kind (furnish).
    const slabMesh = floorMesh()
    const slab = nodeOf('slab', slabMesh)
    const workMesh = new Mesh(new BoxGeometry())
    const work = nodeOf('item', workMesh)
    slab.object.add(work.object)
    const { meshes } = collectNavGeometry(navScene({ slab_a: slab, item_a: work }))
    expect(meshes).toHaveLength(2)
    expect(new Set(meshes)).toEqual(new Set([slabMesh, workMesh]))

    // A child that is not itself collected (a site mark) belongs to its parent.
    const { meshes: withMark } = collectNavGeometry(
      navScene({ slab_a: slab, item_a: { ...work, node: { type: 'light' } } }),
    )
    expect(withMark).toContain(workMesh)
  })

  it('frees only the geometry it created', () => {
    const slabMesh = floorMesh()
    const spy = vi.spyOn(slabMesh.geometry, 'dispose')
    collectNavGeometry(navScene({ slab_a: nodeOf('slab', slabMesh) })).dispose()
    expect(spy).not.toHaveBeenCalled()
  })
})
