/**
 * Doors on the visitor's map: a museum door (`openingKind: 'door'`, stored
 * closed, `swingAngle` 0) is a passage visitors open, so the saved navmesh
 * routes through it and the 3D map draws it open, as the 2D plan's door
 * symbol does. Regression: routes in the Pinacoteca and in "Pompei al MANN"
 * crossed doors the 3D map drew shut ("Ingresso corte", between "Galleria di
 * distribuzione" and "Corte delle sculture"), and a map saved in the editor
 * walled those doors off with Pascal's closed-leaf collider.
 */
import { DoorNode, useInteractive, type AnyNode } from '@pascal-app/core'
import type { NavSceneRegistry } from '@pascal-app/editor'
import { BoxGeometry, Mesh, PlaneGeometry } from 'three'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createRealisticMuseumMap } from '@/mocks/museum-map.mock'
import { openMuseumDoors } from '@/lib/pascal/doors'
import { museumNavigationPath } from '@/lib/pascal/navigation'
import { generateNavMeshFromSceneRegistry } from '@/lib/pascal/utils'

vi.mock('@pascal-app/editor', () => ({ buildFirstPersonColliderWorldFromRegistry: vi.fn() }))

const doors = (nodes: Record<string, AnyNode>) =>
  Object.values(nodes).filter((node): node is DoorNode => node.type === 'door')

afterEach(() => useInteractive.setState({ doors: {} }))

describe('museum doors', () => {
  it('draws every door of the map open in 3D, and forgets it when the map goes', () => {
    // Stored maps type their nodes as unknown; the mock built them with AnyNode.
    const nodes = createRealisticMuseumMap('doors').nodes as Record<string, AnyNode>
    const court = doors(nodes).find((door) => door.name === 'Ingresso corte')!
    // The stored door is shut: that is what the 3D map drew.
    expect(court).toMatchObject({ openingKind: 'door', doorType: 'double', swingAngle: 0 })

    const close = openMuseumDoors(nodes)
    const state = useInteractive.getState().doors
    expect(state[court.id]).toEqual({ swingAngle: Math.PI / 2 })
    // Every door the navmesh lets visitors through, none left shut.
    for (const door of doors(nodes).filter((door) => door.openingKind === 'door'))
      expect(state[door.id]?.swingAngle).toBe(Math.PI / 2)

    close()
    expect(useInteractive.getState().doors).toEqual({})
  })

  it('opens a sliding door by its operation state, not its swing', () => {
    const sliding = DoorNode.parse({ id: 'door_sliding', doorType: 'sliding' })
    openMuseumDoors({ [sliding.id]: sliding })
    expect(useInteractive.getState().doors[sliding.id]).toEqual({ operationState: 1 })
  })

  it('routes through a closed door leaf when saving the navmesh', { timeout: 20_000 }, () => {
    // Two rooms split by a wall at z = 0 with a 2 m doorway, and Pascal's
    // closed-leaf collider (a 6 cm slab) filling the doorway.
    const floor = new Mesh(new PlaneGeometry(10, 10).rotateX(-Math.PI / 2))
    const wallWest = new Mesh(new BoxGeometry(4, 3, 0.2).translate(-3, 1.5, 0))
    const wallEast = new Mesh(new BoxGeometry(4, 3, 0.2).translate(3, 1.5, 0))
    const leaf = new Mesh(new BoxGeometry(1.9, 2.35, 0.06).translate(0, 1.2, 0))
    const registry: NavSceneRegistry = {
      'fallback-level:level_doors': { node: { type: 'level' } as AnyNode, object: floor },
      wall_west: { node: { type: 'wall' } as AnyNode, object: wallWest },
      wall_east: { node: { type: 'wall' } as AnyNode, object: wallEast },
      door_court: { node: { type: 'door' } as AnyNode, object: leaf },
    }
    const mesh = generateNavMeshFromSceneRegistry(registry)!
    expect(museumNavigationPath(mesh, [0, 0, -3], [0, 0, 3])).not.toBeNull()

    // The walls still divide the rooms: the route goes through the doorway.
    const path = museumNavigationPath(mesh, [-3, 0, -3], [-3, 0, 3])!
    expect(path.some(([x, , z]) => Math.abs(z) < 0.5 && Math.abs(x) < 1)).toBe(true)
    for (const object of [floor, wallWest, wallEast, leaf]) object.geometry.dispose()
  })
})
