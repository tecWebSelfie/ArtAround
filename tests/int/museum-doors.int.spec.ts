/**
 * Doors: the stored door is the truth (src/lib/pascal/doors.ts). A director
 * closes a door in the map editor to say visitors can't go through, so a
 * closed door blocks the saved navmeshes and an open one lets routes through.
 * Regression: the demo seed (Pinacoteca) cut a navmesh gap at every door,
 * closed ones included, so routes crossed doors the 3D map drew shut
 * ("Ingresso corte", between "Galleria di distribuzione" and "Corte delle
 * sculture", also in "Pompei al MANN"), and the editor's Open/Close of a swing
 * door shaped the saved navmesh without being saved on the door itself.
 */
import { DoorNode, useInteractive, type AnyNode } from '@pascal-app/core'
import type { NavSceneRegistry } from '@pascal-app/editor'
import type { NavMesh, Vec3 } from 'navcat'
import { generateSoloNavMesh } from 'navcat/blocks'
import { getPositionsAndIndices } from 'navcat/three'
import { BoxGeometry, Mesh, PlaneGeometry } from 'three'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { ENTRANCE, MAP_KEY, navigationMeshes, routeLength } from '../../scripts/seed-demo-museum'
import { OBJECTS, TOURS } from '../../scripts/demo-museum-data'
import { createRealisticMuseumMap } from '@/mocks/museum-map.mock'
import { isDoorOpen, withEditorDoorStates } from '@/lib/pascal/doors'
import { museumNavigationPath } from '@/lib/pascal/navigation'
import { museumNavMeshOptions, wheelchairNavMeshOptions } from '@/lib/pascal/navmesh-options'
import { generateMuseumNavMeshesFromSceneRegistry } from '@/lib/pascal/utils'

vi.mock('@pascal-app/editor', () => ({ buildFirstPersonColliderWorldFromRegistry: vi.fn() }))

afterEach(() => useInteractive.setState({ doors: {} }))

const box = (size: [number, number, number], at: [number, number, number]) =>
  new Mesh(new BoxGeometry(...size).translate(...at))

/**
 * Two rooms split by a wall at z = 0 with a 2 m doorway at x ∈ [-1, 1]; the
 * north room is a 2 m deep corridor. `leaf` is the door's leaf as Pascal's
 * navigation geometry has it: a 6 cm slab, in the doorway when closed, swung
 * 90° into the corridor when open (one full-width slab, as Pascal models it).
 */
function rooms(door: DoorNode, leaf: Mesh): NavSceneRegistry {
  const entry = (type: string, object: Mesh) => ({ node: { type } as AnyNode, object })
  return {
    'fallback-level:level_doors': entry(
      'level',
      new Mesh(new PlaneGeometry(10, 7).rotateX(-Math.PI / 2).translate(0, 0, -1.5)),
    ),
    wall_west: entry('wall', box([4, 3, 0.2], [-3, 1.5, 0])),
    wall_east: entry('wall', box([4, 3, 0.2], [3, 1.5, 0])),
    wall_north: entry('wall', box([10, 3, 0.2], [0, 1.5, 2])),
    [door.id]: { node: door, object: leaf },
  }
}

const closedLeaf = () => box([1.9, 2.35, 0.06], [0, 1.2, 0])
const openLeaf = () => box([0.06, 2.35, 1.9], [-1, 1.2, 0.95])
const doubleDoor = (swingAngle: number) =>
  DoorNode.parse({ id: 'door_court', doorType: 'double', leafCount: 2, width: 2, swingAngle })

describe('saved navmeshes and doors', { timeout: 60_000 }, () => {
  it('blocks a closed door, in both profiles', () => {
    const profiles = generateMuseumNavMeshesFromSceneRegistry(rooms(doubleDoor(0), closedLeaf()))!
    for (const mesh of [profiles.pedestrian, profiles.wheelchair])
      expect(museumNavigationPath(mesh, [0, 0, -3], [0, 0, 1])).toBeNull()
  })

  it('routes through an open door, its swung leaf no wall across the corridor', () => {
    const profiles = generateMuseumNavMeshesFromSceneRegistry(
      rooms(doubleDoor(Math.PI / 2), openLeaf()),
    )!
    for (const mesh of [profiles.pedestrian, profiles.wheelchair]) {
      expect(museumNavigationPath(mesh, [0, 0, -3], [0, 0, 1])).not.toBeNull()
      // Along the corridor, past the hinge side of the doorway.
      expect(museumNavigationPath(mesh, [-4, 0, 1], [4, 0, 1])).not.toBeNull()
    }
  })

  it('follows the editor Open/Close of a door, and saves it on the door', () => {
    const door = doubleDoor(0)
    useInteractive.getState().setDoorOpenState(door.id, { swingAngle: Math.PI / 2 })
    const profiles = generateMuseumNavMeshesFromSceneRegistry(rooms(door, openLeaf()))!
    expect(museumNavigationPath(profiles.pedestrian, [-4, 0, 1], [4, 0, 1])).not.toBeNull()
    const saved = withEditorDoorStates({ nodes: { [door.id]: door } }).nodes[door.id]
    expect(isDoorOpen(saved as DoorNode)).toBe(true)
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
      await import('@/app/[lng]/(frontend)/museum/[id]/navigation/use-tour-navigation')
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
