import { levelOf, onLevel } from '@/features/map/lib/levels'
import { museumObjectId } from '@/features/tour-navigation/lib/tour-navigation'

/**
 * Which placed works the 3D map outlines (`WorkOutlines` in `MuseumMap`):
 * node ids split into the plain outline and the focused one (the work
 * hovered, or the one whose card is open). With `levelId`, only the works
 * on that floor, as every other map layer: the outline pass draws each object
 * listed whatever Pascal hides, so a work upstairs (hidden) or downstairs
 * (under the slab) would show as a silhouette over the floor shown.
 */
export function outlinedWorks(
  nodes: Readonly<Record<string, unknown>>,
  {
    hovered = null,
    opened = null,
    levelId = null,
  }: { hovered?: string | null; opened?: string | null; levelId?: string | null },
) {
  const shown = onLevel(levelId)
  const lists = { plain: [] as string[], focused: [] as string[] }
  for (const node of Object.values(nodes)) {
    const id = museumObjectId(node)
    if (!id) continue
    const nodeId = (node as { id: string }).id
    if (!shown(levelOf(nodes, nodeId))) continue
    lists[nodeId === hovered || id === opened ? 'focused' : 'plain'].push(nodeId)
  }
  return lists
}
