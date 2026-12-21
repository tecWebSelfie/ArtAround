/**
 * Worker thread that builds a museum's two visitor navmeshes for the
 * `buildMuseumNavMeshes` job (src/tasks/buildMuseumNavMeshes.ts), so the
 * 10-19 s of synchronous navcat work never blocks the server's event loop
 * and a build that runs out of memory ends this worker, not the server
 * (`runNavMeshWorker` sets its heap limit).
 *
 * Receives `{ positions, indices, nodes }` (the walkable triangles the map
 * editor sent and the stored map's nodes, for the stairs and lifts) and
 * answers `{ pedestrian, wheelchair }` as JSON text: the form the navmeshes
 * are stored in, as they were when the editor sent them over HTTP.
 *
 * Bundled for production by `scripts/build-standalone-scripts.mjs`
 * (`standalone-navmesh-worker.mjs`); in development the runner loads this
 * source through tsx.
 */
import { parentPort } from 'node:worker_threads'

import { visitorNavMeshes } from '@/features/tour-navigation/lib/visitor-navmeshes'

type Request = {
  positions: Float32Array
  indices: Uint32Array
  nodes: Record<string, unknown>
}

parentPort?.once('message', ({ positions, indices, nodes }: Request) => {
  try {
    const { pedestrian, wheelchair } = visitorNavMeshes({ positions, indices }, nodes)
    parentPort?.postMessage({
      pedestrian: JSON.stringify(pedestrian),
      wheelchair: JSON.stringify(wheelchair),
    })
  } catch (error) {
    parentPort?.postMessage({ error: error instanceof Error ? error.message : String(error) })
  }
})
