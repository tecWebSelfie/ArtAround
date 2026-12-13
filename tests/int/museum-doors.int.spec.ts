/**
 * Doors: the stored door is the truth (src/features/tour-navigation/lib/doors.ts). A director
 * closes a door in the map editor to say visitors can't go through, so a
 * closed door blocks the saved navmeshes and an open one lets routes through.
 * Regression: the demo seed (Pinacoteca) cut a navmesh gap at every door,
 * closed ones included, so routes crossed doors the 3D map drew shut
 * ("Ingresso corte", between "Galleria di distribuzione" and "Corte delle
 * sculture", also in "Pompei al MANN"), and the editor's Open/Close of a swing
 * door shaped the saved navmesh without being saved on the door itself.
 */
import { DoorNode, useInteractive, type AnyNode } from '@pascal-app/core'
import type { NavMesh, Vec3 } from 'navcat'
import { generateSoloNavMesh } from 'navcat/blocks'
import { getPositionsAndIndices } from 'navcat/three'
import { BoxGeometry, Group, Mesh, PlaneGeometry } from 'three'
import { afterEach, beforeAll, describe, expect, it } from 'vitest'
import { ENTRANCE, MAP_KEY, navigationMeshes, routeLength } from '../../scripts/seed-demo-museum'
import { OBJECTS, TOURS } from '../../scripts/demo-museum-data'
import { createRealisticMuseumMap } from '@/mocks/museum-map.mock'
import { isDoorOpen } from '@/features/tour-navigation/lib/doors'
import { museumNavigationPath } from '@/features/tour-navigation/lib/navigation'
import {
  museumNavMeshOptions,
  wheelchairNavMeshOptions,
} from '@/features/tour-navigation/lib/navmesh-options'
import { generateMuseumNavMeshesFromSceneRegistry } from '@/features/map/lib/utils'
import { navScene, nodeOf } from './nav-scene'

afterEach(() => useInteractive.setState({ doors: {} }))

const box = (size: [number, number, number], at: [number, number, number]) =>
  new Mesh(new BoxGeometry(...size).translate(...at))

/**
 * Two rooms split by a wall at z = 0 with a 2 m doorway at x ∈ [-1, 1]; the
 * north room is a 2 m deep corridor. The door node stands in the doorway as
 * Pascal mounts it (its origin at the middle of the opening, and with meshes
 * of its own: a frame and a leaf drawn however it is posed, which navigation
 * must not read, only the stored state).
 */
function rooms(door: DoorNode) {
  const doorRoot = new Group()
  doorRoot.position.set(0, door.height / 2, 0)
  doorRoot.add(box([0.06, 2.35, 1.9], [-1, 0, 0.95]))
  return navScene({
    slab_floor: nodeOf(
      'slab',
      new Mesh(new PlaneGeometry(10, 7).rotateX(-Math.PI / 2).translate(0, 0, -1.5)),
    ),
    wall_west: nodeOf('wall', box([4, 3, 0.2], [-3, 1.5, 0])),
    wall_east: nodeOf('wall', box([4, 3, 0.2], [3, 1.5, 0])),
    wall_north: nodeOf('wall', box([10, 3, 0.2], [0, 1.5, 2])),
    [door.id]: { node: door, object: doorRoot },
  })
}

const door = (state: Partial<DoorNode>) =>
  DoorNode.parse({ id: 'door_court', doorType: 'double', leafCount: 2, width: 2, ...state })
const profilesOf = (node: DoorNode) => generateMuseumNavMeshesFromSceneRegistry(rooms(node))!
// From the south room into the corridor, and along the corridor past the hinge side.
const through = (mesh: NavMesh) => museumNavigationPath(mesh, [0, 0, -3], [0, 0, 1])
const alongCorridor = (mesh: NavMesh) => museumNavigationPath(mesh, [-4, 0, 1], [4, 0, 1])

describe('saved navmeshes and doors', { timeout: 60_000 }, () => {
  it('blocks a closed door, in both profiles', () => {
    const profiles = profilesOf(door({ swingAngle: 0 }))
    for (const mesh of [profiles.pedestrian, profiles.wheelchair]) expect(through(mesh)).toBeNull()
  })

  it('routes through an open door, with no leaf across the corridor', () => {
    const profiles = profilesOf(door({ swingAngle: Math.PI / 2 }))
    for (const mesh of [profiles.pedestrian, profiles.wheelchair]) {
      expect(through(mesh)).not.toBeNull()
      expect(alongCorridor(mesh)).not.toBeNull()
    }
  })

  it('reads a swing door as open from half its swing, as the door panel slider stores it', () => {
    // The slider moves in 5° steps, so partly open values are stored.
    const degrees = (value: number) => (value * Math.PI) / 180
    expect(through(profilesOf(door({ swingAngle: degrees(40) })).pedestrian)).toBeNull()
    expect(through(profilesOf(door({ swingAngle: degrees(45) })).pedestrian)).not.toBeNull()
  })

  it('follows operation doors by their stored state', () => {
    const sliding = (operationState: number) =>
      door({ doorType: 'sliding', leafCount: 1, operationState })
    expect(through(profilesOf(sliding(0)).pedestrian)).toBeNull()
    expect(through(profilesOf(sliding(0.8)).pedestrian)).toBeNull()
    expect(through(profilesOf(sliding(0.85)).pedestrian)).not.toBeNull()
  })

  it('lets visitors through a leafless opening however it is stored', () => {
    expect(
      through(profilesOf(door({ openingKind: 'opening', swingAngle: 0 })).pedestrian),
    ).not.toBeNull()
  })

  it('ignores the editor Open/Close preview: a stored closed door still blocks', () => {
    // Pascal's action menu (and its "swap hinge side") swings the leaf open
    // transiently, never writing the door.
    const closed = door({ swingAngle: 0 })
    useInteractive.getState().setDoorOpenState(closed.id, { swingAngle: Math.PI / 2 })
    expect(through(profilesOf(closed).pedestrian)).toBeNull()
  })

  it('ignores the editor Open/Close preview: a stored open door still routes', () => {
    const open = door({ swingAngle: Math.PI / 2 })
    useInteractive.getState().setDoorOpenState(open.id, { swingAngle: 0 })
    expect(through(profilesOf(open).pedestrian)).not.toBeNull()
  })
})

describe('the demo museum (Pinacoteca)', { timeout: 300_000 }, () => {
  type Map = ReturnType<typeof createRealisticMuseumMap>
  const doorNamed = (map: Map, name: string) =>
    Object.values(map.nodes as Record<string, AnyNode>).find(
      (node): node is DoorNode => node.type === 'door' && node.name === name,
    )!
  const navMeshes = (map: Map) => {
    const meshes = navigationMeshes(map)
    const [positions, indices] = getPositionsAndIndices(meshes)
    for (const mesh of meshes) mesh.geometry.dispose()
    return {
      walking: generateSoloNavMesh({ positions, indices }, museumNavMeshOptions).navMesh,
      wheelchair: generateSoloNavMesh({ positions, indices }, wheelchairNavMeshOptions).navMesh,
    }
  }
  const position = (title: string) => {
    const object = OBJECTS.find((o) => o.contents.some((content) => content.title === title))!
    return [object.position[0], 0, object.position[1]] as Vec3
  }
  let seeded: { walking: NavMesh; wheelchair: NavMesh }
  beforeAll(() => {
    seeded = navMeshes(createRealisticMuseumMap(MAP_KEY))
  }, 300_000)

  it('stores open the doors visitors walk through', () => {
    const map = createRealisticMuseumMap(MAP_KEY)
    const names = [
      'Ingresso principale',
      'Ingresso corte',
      'Ingresso mostra temporanea',
      'Accesso servizi',
    ]
    expect(names.filter((name) => !isDoorOpen(doorNamed(map, name)))).toEqual([])
    // The emergency exits stay shut.
    expect(isDoorOpen(doorNamed(map, 'Uscita di sicurezza est'))).toBe(false)
  })

  it('routes every demo tour', () => {
    const unroutable = TOURS.flatMap((tour) => {
      const stops = tour.stops.map(position)
      const walking = routeLength(seeded.walking, stops).failedLeg
      const wheelchair = tour.wheelchairAccessible
        ? routeLength(seeded.wheelchair, stops).failedLeg
        : undefined
      return walking || wheelchair ? [{ tour: tour.title, walking, wheelchair }] : []
    })
    expect(unroutable).toEqual([])
  })

  it('walls off a court whose doors are closed', () => {
    const map = createRealisticMuseumMap(MAP_KEY)
    for (const name of ['Ingresso corte', 'Ingresso mostra temporanea'])
      doorNamed(map, name).swingAngle = 0
    const { walking } = navMeshes(map)
    // A work in the "Corte delle sculture" (x 11–19, z 9–17).
    expect(museumNavigationPath(walking, ENTRANCE, [15, 0, 11.6])).toBeNull()
    expect(museumNavigationPath(seeded.walking, ENTRANCE, [15, 0, 11.6])).not.toBeNull()
  })
})

// The navigation hooks module is large: a cold import took over Vitest's 5 s.
describe('a destination closed doors cut off', { timeout: 60_000 }, () => {
  it('says there is no route, even before the visitor says where they are', async () => {
    // Without a position the route is previewed from an entrance: when no
    // entrance reaches the destination, the strip said "Where are you?" and
    // the map drew nothing, as if the way were still to be found.
    const { directionsStatus } =
      await import('@/features/tour-navigation/hooks/use-tour-navigation')
    const state = { complete: false, atDestination: false, hasDestination: true, hasSteps: false }
    expect(directionsStatus({ ...state, positioned: false, routeUnavailable: true })).toBe(
      'unavailable',
    )
    expect(directionsStatus({ ...state, positioned: true, routeUnavailable: true })).toBe(
      'unavailable',
    )
    // A destination the entrance reaches still asks where the visitor is.
    expect(directionsStatus({ ...state, positioned: false, routeUnavailable: false })).toBe(
      'no-position',
    )
  })
})
