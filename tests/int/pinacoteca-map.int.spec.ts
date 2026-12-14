import {
  createDefaultQueryFilter,
  findPath,
  FindPathResultFlags,
  type NavMesh,
  type Vec3,
} from 'navcat'
import { describe, expect, it } from 'vitest'
import { LIFT_FLAG } from '@/features/tour-navigation/lib/floor-connections'
import { levelElevations, levelOf } from '@/features/map/lib/levels'
import { museumNavigationPath } from '@/features/tour-navigation/lib/navigation'
import { museumRooms, roomAt } from '@/features/museums/lib/museum-rooms'
import { generateMapNavMeshes } from '../../scripts/map-kit'
import { createPinacotecaMap } from '../../scripts/museum-maps/pinacoteca'

/**
 * The Pinacoteca's seed map (`scripts/museum-maps/pinacoteca.ts`): its three
 * floors are joined for walkers by the stair or the lift and for wheelchairs
 * by the lift only, the stepped entrance is walkers-only while the step-free
 * one takes everyone, the bookshop's two steps stay out of a wheelchair's
 * reach, and the closed doors do close their ways.
 */

describe('the Pinacoteca map', { timeout: 300_000 }, () => {
  const { map, levels, entrances } = createPinacotecaMap()
  const elevations = levelElevations(map.nodes)
  /** A level-local plan point as a world point on its floor. */
  const at = (levelId: string, [x, z]: [number, number], y = 0.05): Vec3 => [
    x,
    (elevations.get(levelId)?.baseY ?? 0) + y,
    z,
  ]

  const porch = at(levels.ground.id, [20, -4.5], -0.55)
  const accessible = at(levels.ground.id, [-1, 12])
  const atrium = at(levels.ground.id, [10, 5])
  const groundCorridor = at(levels.ground.id, [10, 13])
  const bookshop = at(levels.ground.id, [37, 5], 0.35)
  const sala2 = at(levels.first.id, [15, 5])
  const sala3 = at(levels.first.id, [25, 5])
  const basementCorridor = at(levels.basement.id, [10, 13])
  const toilets = at(levels.basement.id, [13, 20])
  const deposito = at(levels.basement.id, [28, 20])

  const meshes = generateMapNavMeshes(map)
  const reachable = (mesh: NavMesh, from: Vec3, to: Vec3) =>
    museumNavigationPath(mesh, from, to) !== null
  /** A walking route that leaves the lift out. */
  const withoutLift = (from: Vec3, to: Vec3) => {
    const filter = Object.assign(createDefaultQueryFilter(), { excludeFlags: LIFT_FLAG })
    const result = findPath(meshes.pedestrian, from, to, [0.5, 0.6, 0.5], filter)
    return Boolean(result.flags & FindPathResultFlags.COMPLETE_PATH)
  }

  it('stacks the basement, the ground floor and the galleries', () => {
    expect(
      [...elevations.values()].sort((a, b) => a.ordinal - b.ordinal).map(({ ordinal }) => ordinal),
    ).toEqual([-1, 0, 1])
    expect([...elevations.values()].map(({ baseY }) => baseY).sort((a, b) => a - b)).toEqual([
      0, 3, 6.8,
    ])
  })

  it('joins the floors with one stair and one lift between each pair', () => {
    expect(meshes.connections).toEqual({
      pedestrian: { lifts: 2, stairs: 1 },
      wheelchair: { lifts: 2, stairs: 0 },
    })
  })

  it('walks from the main entrance up to the galleries and down to the toilets', () => {
    expect(reachable(meshes.pedestrian, porch, sala2)).toBe(true)
    expect(reachable(meshes.pedestrian, porch, toilets)).toBe(true)
    // The basement has no stair: without the lift it is out of reach.
    expect(withoutLift(porch, sala2)).toBe(true)
    expect(withoutLift(porch, toilets)).toBe(false)
  })

  it('takes wheelchairs in from the step-free entrance only, by lift', () => {
    expect(reachable(meshes.wheelchair, accessible, sala2)).toBe(true)
    expect(reachable(meshes.wheelchair, accessible, toilets)).toBe(true)
    // Four 15 cm steps at the main entrance: a climb a wheelchair refuses.
    expect(reachable(meshes.wheelchair, porch, atrium)).toBe(false)
  })

  it('keeps the bookshop at the top of two steps out of a wheelchair route', () => {
    expect(reachable(meshes.pedestrian, groundCorridor, bookshop)).toBe(true)
    expect(reachable(meshes.wheelchair, groundCorridor, bookshop)).toBe(false)
  })

  it('walls off the storage behind its closed door', () => {
    expect(reachable(meshes.pedestrian, basementCorridor, deposito)).toBe(false)
  })

  it('makes the closed gallery door a detour through the corridor', () => {
    const path = museumNavigationPath(meshes.pedestrian, sala2, sala3)
    expect(path).not.toBeNull()
    let length = 0
    for (let index = 1; index < path!.length; index++) {
      const [a, b] = [path![index - 1]!, path![index]!]
      length += Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2])
    }
    // Straight through the closed door would be 10 m.
    expect(length).toBeGreaterThan(15)
  })

  it('tells apart rooms that share a plan point on different floors', () => {
    const rooms = museumRooms(map.nodes)
    expect(roomAt(rooms.rooms, [10, 13], levels.ground.id)?.name).toBe('Corridoio')
    expect(roomAt(rooms.rooms, [10, 13], levels.first.id)?.name).toBe('Corridoio superiore')
    expect(roomAt(rooms.rooms, [10, 13], levels.basement.id)?.name).toBe('Corridoio interrato')
    expect(levelOf(map.nodes, entrances.main.id)).toBe(levels.ground.id)
  })
})
