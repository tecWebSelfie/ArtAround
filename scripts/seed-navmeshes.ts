/**
 * Gives the walkable routes back to the museums that have a map but no
 * navmeshes, at every boot's seed (`src/seed.ts`).
 *
 * Without them a tour opens with no entrance to choose, no avatar and no
 * route. The catalog seed generates navmeshes only for a map it writes, so
 * museums stored before that, whose map the staff has since edited, never got
 * any until someone saved their map in the editor. Here the stored map is only
 * read. Navmeshes that exist are never redone: the editor's come from the
 * mounted scene and are more faithful. `navMeshSource` stays empty, so the
 * next save in the editor replaces these with its own.
 */
import { validateBuildJson } from '@pascal-app/core'
import type { Payload } from 'payload'

import { generateMapNavMeshes } from './map-kit'

export async function backfillNavMeshes(payload: Payload): Promise<number> {
  const missing = await payload.find({
    collection: 'museums',
    where: {
      and: [
        { map: { exists: true } },
        { or: [{ navMesh: { exists: false } }, { navMeshWheelchair: { exists: false } }] },
      ],
    },
    pagination: false,
    depth: 0,
    overrideAccess: true,
    select: { name: true },
  })
  let filled = 0
  // One at a time, map included: each build costs memory the boot must spare.
  for (const { id, name } of missing.docs) {
    // A map that can't be built must not cost the other museums their routes,
    // nor the boot its seed.
    try {
      const museum = await payload.findByID({
        collection: 'museums',
        id,
        depth: 0,
        overrideAccess: true,
        select: { map: true },
      })
      const map = validateBuildJson(museum.map).parsed
      // Nothing to walk on yet (a museum just created): the editor's first
      // save builds its routes.
      if (
        !map ||
        !Object.values(map.nodes).some((node) => (node as { type?: string }).type === 'slab')
      )
        continue
      const started = performance.now()
      const { pedestrian, wheelchair } = generateMapNavMeshes(map)
      await payload.update({
        collection: 'museums',
        id,
        depth: 0,
        overrideAccess: true,
        data: { navMesh: pedestrian, navMeshWheelchair: wheelchair },
        select: { navMeshSource: true },
        // Only the navmeshes changed: no search or tour refresh (see Museums).
        context: { navMeshBuild: true },
      })
      filled++
      console.log(
        `Missing navmeshes of "${name}" built in ${Math.round(performance.now() - started)} ms`,
      )
    } catch (error) {
      console.warn(`Navmeshes of "${name}" not built:`, error)
    }
  }
  return filled
}
