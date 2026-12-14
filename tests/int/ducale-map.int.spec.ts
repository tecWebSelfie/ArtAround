import {
  createDefaultQueryFilter,
  findPath,
  FindPathResultFlags,
  type NavMesh,
  type Vec3,
} from 'navcat'
import { describe, expect, it } from 'vitest'
import { LIFT_FLAG } from '@/features/tour-navigation/lib/floor-connections'
import { levelElevations } from '@/features/map/lib/levels'
import { museumNavigationPath } from '@/features/tour-navigation/lib/navigation'
import { ExitEntranceNode } from '@/features/map-editor/museum-plugin/exit-entrance-node'
import { generateMapNavMeshes, placeWorkItems } from '../../scripts/map-kit'
import { createDucaleMap } from '../../scripts/museum-maps/ducale'

/**
 * Palazzo Ducale's seed map (`scripts/museum-maps/ducale.ts`): three floors
 * joined by two Scala d'Oro flights and no lift (the catalog declares none),
 * every catalog work reachable on foot from the Porta del Frumento.
 */
describe('the Palazzo Ducale map', { timeout: 300_000 }, () => {
  const { map, levels, spots } = createDucaleMap()
  const works = Object.keys(spots).map((key) => ({ key, id: `object-${key}`, name: key }))
  placeWorkItems(map, levels, spots, works, 'seed-ducale')
  const elevations = levelElevations(map.nodes)
  const at = (level: keyof typeof levels, [x, z]: [number, number], y = 0.05): Vec3 => [
    x,
    (elevations.get(levels[level].id)?.baseY ?? 0) + y,
    z,
  ]
  const main = at('ground', [15, -1])

  const meshes = generateMapNavMeshes(map)
  const reachable = (mesh: NavMesh, from: Vec3, to: Vec3) =>
    museumNavigationPath(mesh, from, to) !== null
  /** A walking route that leaves the lift out. */
  const withoutLift = (from: Vec3, to: Vec3) => {
    const filter = Object.assign(createDefaultQueryFilter(), { excludeFlags: LIFT_FLAG })
    const result = findPath(meshes.pedestrian, from, to, [0.5, 0.6, 0.5], filter)
    return Boolean(result.flags & FindPathResultFlags.COMPLETE_PATH)
  }

  it('joins the three floors by two flights and no lift', () => {
    expect(meshes.connections).toEqual({
      pedestrian: { lifts: 0, stairs: 2 },
      wheelchair: { lifts: 0, stairs: 0 },
    })
  })

  it('walks from the Porta del Frumento to every work, even avoiding the lift', () => {
    for (const spot of Object.values(spots)) {
      const point = at(spot.level, spot.position)
      expect(reachable(meshes.pedestrian, main, point)).toBe(true)
      expect(withoutLift(main, point)).toBe(true)
    }
  })

  it('keeps the upper floors out of a wheelchair route', () => {
    // The catalog declares this museum without an elevator.
    for (const spot of Object.values(spots)) {
      expect(reachable(meshes.wheelchair, main, at(spot.level, spot.position))).toBe(false)
    }
  })

  it('places each catalog work as an item under its own floor', () => {
    const nodes = map.nodes as Record<string, { parentId?: string | null }>
    for (const [key, spot] of Object.entries(spots)) {
      expect(nodes[`item_seed_ducale_${key.replaceAll('-', '_')}`]?.parentId).toBe(
        levels[spot.level].id,
      )
    }
  })

  it('keeps the entrance id saved tours reference', () => {
    const ids = Object.values(map.nodes).flatMap((node) => {
      const entrance = ExitEntranceNode.safeParse(node)
      return entrance.success ? [entrance.data.id] : []
    })
    expect(ids).toContain('exitEntrance_ducale_main')
  })
})
