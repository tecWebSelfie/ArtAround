/**
 * The shared setup of the seed-map specs (`tests/int/*-map.int.spec.ts`):
 * a museum's map from `scripts/museum-maps/`, its floors' elevations, both
 * navmeshes as the seed builds them, and the route checks every spec asks.
 */
import {
  createDefaultQueryFilter,
  findPath,
  FindPathResultFlags,
  type NavMesh,
  type Vec3,
} from 'navcat'
import type { ParsedBuildJson } from '@pascal-app/core'
import { levelElevations } from '@/features/map/lib/levels'
import { LIFT_FLAG } from '@/features/tour-navigation/lib/floor-connections'
import { museumNavigationPath } from '@/features/tour-navigation/lib/navigation'
import { generateMapNavMeshes, placeWorkItems } from '../../scripts/map-kit'

type Levels = Record<string, { id: string }>

/**
 * Places a catalog map's works as the seed does (one work per spot, ids
 * `object-<key>`), under the seed's map key `seed-<museum>`.
 */
export function placeCatalogWorks(
  {
    map,
    levels,
    spots,
  }: { map: ParsedBuildJson; levels: Levels; spots: Parameters<typeof placeWorkItems>[2] },
  museum: string,
) {
  const works = Object.keys(spots).map((key) => ({ key, id: `object-${key}`, name: key }))
  placeWorkItems(
    map,
    levels as Parameters<typeof placeWorkItems>[1],
    spots,
    works,
    `seed-${museum}`,
  )
}

/** Builds the navmeshes of a seed map and the helpers its spec measures with. */
export function seedMapFixture<L extends Levels>(map: ParsedBuildJson, levels: L) {
  const elevations = levelElevations(map.nodes)
  /** A level-local plan point as a world point `y` above that floor. */
  const at = (level: keyof L, [x, z]: [number, number], y = 0.05): Vec3 => [
    x,
    (elevations.get(levels[level]!.id)?.baseY ?? 0) + y,
    z,
  ]
  const meshes = generateMapNavMeshes(map)
  const reachable = (mesh: NavMesh, from: Vec3, to: Vec3) =>
    museumNavigationPath(mesh, from, to) !== null
  /** A walking route that leaves the lift out. */
  const withoutLift = (from: Vec3, to: Vec3) => {
    const filter = Object.assign(createDefaultQueryFilter(), { excludeFlags: LIFT_FLAG })
    const result = findPath(meshes.pedestrian, from, to, [0.5, 0.6, 0.5], filter)
    return Boolean(result.flags & FindPathResultFlags.COMPLETE_PATH)
  }
  return { elevations, at, meshes, reachable, withoutLift }
}
