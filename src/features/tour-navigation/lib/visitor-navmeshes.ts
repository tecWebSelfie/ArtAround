import { generateSoloNavMesh, type SoloNavMeshInput } from 'navcat/blocks'
import { addFloorConnections } from './floor-connections'
import { museumNavMeshOptions, wheelchairNavMeshOptions } from './navmesh-options'

/**
 * The job queue that builds the navmeshes of a saved map
 * (`buildMuseumNavMeshes`): one build at a time on the whole server.
 */
export const NAVMESH_QUEUE = 'navmesh'

/**
 * Both saved visitor navmeshes from one set of walkable triangles, with their
 * floors joined: stairs and lifts for walkers, lifts only for wheelchairs
 * (`floor-connections.ts`; each floor is an island until then). The single
 * place that rule lives, shared by the job that builds a saved map's
 * navmeshes (the worker `src/scripts/navmesh-worker.ts`, on the triangles the
 * editor sent) and the seed (stored map, `scripts/map-kit.ts`).
 * `connections` counts what got attached, for the seed's checks.
 */
export function visitorNavMeshes(
  input: SoloNavMeshInput,
  nodes: Readonly<Record<string, unknown>>,
) {
  const pedestrian = generateSoloNavMesh(input, museumNavMeshOptions).navMesh
  const wheelchair = generateSoloNavMesh(input, wheelchairNavMeshOptions).navMesh
  return {
    pedestrian,
    wheelchair,
    connections: {
      pedestrian: addFloorConnections(pedestrian, nodes),
      wheelchair: addFloorConnections(wheelchair, nodes, { stairs: false }),
    },
  }
}
