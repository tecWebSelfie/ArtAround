/**
 * Tour navigation: task that builds a museum's two visitor navmeshes (walking
 * and wheelchair, floors joined by stairs and lifts) from the walkable
 * triangles the map editor last sent (`museum-nav-geometries`). Queued by the
 * museum's `acceptNavGeometry` hook whenever a save brings new triangles; see
 * docs/tour-navigation.md → Saving the map.
 *
 * One build at a time on the whole server (the `navmesh` queue runs one job
 * per tick, and Payload never overlaps a queue's ticks), and per museum only
 * the latest save counts: a newer save deletes the builds still waiting
 * (`queueNavMeshBuild`). No concurrency key: Payload never runs a key again
 * while a job holding it stays `processing`, as one left by a server killed
 * mid-build does for good. The work itself runs in a worker thread
 * (`runNavMeshWorker`). Until it is done visitors keep the stored navmeshes;
 * `navMeshSource` then names the build key (`navBuildKey`) they come from, which is how
 * the editor shows that the visitors' routes are up to date.
 */

import { createNavMesh } from 'navcat'
import type { PayloadRequest, TaskConfig } from 'payload'

import { mapNodes } from '@/features/map-editor/museum-plugin/markers-in-map'
import { decodeNavGeometry } from '@/features/tour-navigation/lib/nav-geometry-codec'
import { runNavMeshWorker } from '@/features/tour-navigation/lib/run-navmesh-worker'

/** Builds and stores the navmeshes of `museumId` from its stored triangles. */
export async function buildMuseumNavMeshes(
  req: PayloadRequest,
  museumId: string,
): Promise<{ status: 'no-geometry' | 'malformed' | 'built' }> {
  const { payload } = req
  const [{ docs }, museum] = await Promise.all([
    payload.find({
      collection: 'museum-nav-geometries',
      where: { museum: { equals: museumId } },
      limit: 1,
      depth: 0,
      overrideAccess: true,
      req,
    }),
    payload.findByID({
      collection: 'museums',
      id: museumId,
      depth: 0,
      select: { map: true },
      overrideAccess: true,
      // A museum deleted while its build waited: nothing left to build.
      disableErrors: true,
      req,
    }),
  ])
  const geometry = docs[0]
  if (!geometry || !museum) return { status: 'no-geometry' }
  // Checked again on save; a stored geometry that no longer decodes is never
  // built (nor retried) rather than failing the worker.
  const input = decodeNavGeometry({
    positions: geometry.positions ?? '',
    indices: geometry.indices ?? '',
  })
  if (!input) return { status: 'malformed' }
  // A map with nothing to walk on gets empty navmeshes: no route at all
  // rather than the removed floors' ones. Otherwise the stairs and lifts that
  // join the floors come from the stored map, saved with these triangles.
  const { pedestrian, wheelchair } =
    input.indices.length === 0
      ? { pedestrian: createNavMesh(), wheelchair: createNavMesh() }
      : await runNavMeshWorker(input, mapNodes(museum.map) ?? {})
  await payload.update({
    collection: 'museums',
    id: museumId,
    data: { navMesh: pedestrian, navMeshWheelchair: wheelchair, navMeshSource: geometry.hash },
    depth: 0,
    // Nothing to read back: the stored museum is megabytes.
    select: { navMeshSource: true },
    overrideAccess: true,
    // Only the navmeshes changed: no search or tour refresh (see Museums).
    context: { navMeshBuild: true },
    req,
  })
  return { status: 'built' }
}

export const buildMuseumNavMeshesTask: TaskConfig<'buildMuseumNavMeshes'> = {
  slug: 'buildMuseumNavMeshes',
  label: "Build a museum's visitor navmeshes from its map's walkable triangles",
  inputSchema: [{ name: 'museumId', type: 'text', required: true }],
  outputSchema: [{ name: 'status', type: 'text', required: true }],
  // One more try for a transient failure (a worker killed with the server);
  // the next map save queues a fresh build anyway.
  retries: 1,
  handler: async ({ input, req }) => ({
    output: await buildMuseumNavMeshes(req, input.museumId),
  }),
}
