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
 * (`supersedes`). The work itself runs in a worker thread
 * (`runNavMeshWorker`). Until it is done visitors keep the stored navmeshes;
 * `navMeshSource` then names the geometry they were built from, which is how
 * the editor shows that the visitors' routes are up to date.
 */

import type { PayloadRequest, TaskConfig } from 'payload'

import { decodeNavGeometry } from '@/features/tour-navigation/lib/nav-geometry-codec'
import {
  runNavMeshWorker,
  type VisitorNavMeshes,
} from '@/features/tour-navigation/lib/run-navmesh-worker'

type BuildRunner = (
  input: NonNullable<ReturnType<typeof decodeNavGeometry>>,
  nodes: Record<string, unknown>,
) => Promise<VisitorNavMeshes>

/**
 * Builds and stores the navmeshes of `museumId`. `run` builds them (a worker
 * thread; the specs pass the in-process builder).
 */
export async function buildMuseumNavMeshes(
  req: PayloadRequest,
  museumId: string,
  run: BuildRunner = runNavMeshWorker,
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
  const input = decodeNavGeometry(geometry)
  if (!input) return { status: 'malformed' }
  // The stairs and lifts that join the floors come from the stored map,
  // saved in the same request as these triangles.
  const nodes = ((museum.map as { nodes?: Record<string, unknown> } | null)?.nodes ?? {}) as Record<
    string,
    unknown
  >
  const { pedestrian, wheelchair } = await run(input, nodes)
  await payload.update({
    collection: 'museums',
    id: museumId,
    data: { navMesh: pedestrian, navMeshWheelchair: wheelchair, navMeshSource: geometry.hash },
    depth: 0,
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
  concurrency: {
    key: ({ input }) => `navmesh:${input.museumId}`,
    exclusive: true,
    supersedes: true,
  },
  handler: async ({ input, req }) => ({
    output: await buildMuseumNavMeshes(req, input.museumId),
  }),
}
