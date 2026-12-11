/**
 * Places the catalog's works on a museum's map (used by `seed-catalog.ts`).
 */
import {
  ItemNode,
  LevelNode,
  type ParsedBuildJson,
  validateBuildJson,
  ZoneNode,
} from '@pascal-app/core'
import { placeableObjectAsset } from '../src/features/object-models/lib/object-assets'
import { placedObjectIds } from '../src/features/tour-navigation/lib/tour-navigation'

type Work = { id: string; name: string }
type SceneLevel = { id: string; children?: string[] }

/** The middle of a room's polygon, where its work stands. */
function centroid(polygon: [number, number][]) {
  const x = polygon.reduce((sum, [px]) => sum + px, 0) / polygon.length
  const z = polygon.reduce((sum, [, pz]) => sum + pz, 0) / polygon.length
  return [x, 0, z]
}

/**
 * Stands catalog works in the scene, one per room of the realistic map, so
 * the museum exhibits them: `museums.objects` is derived from the placed
 * `museum-objects` items when the museum is saved (`syncMuseumObjects`).
 * `firstRoom` skips the rooms the works already placed occupy. A scene
 * without a level or rooms has nowhere to stand them and is returned as is.
 */
export function placeObjects(map: ParsedBuildJson, objects: Work[], firstRoom = 0) {
  const nodes = map.nodes as Record<string, unknown>
  const level = Object.values(nodes).find((node) => LevelNode.safeParse(node).success) as
    SceneLevel | undefined
  const rooms = Object.values(nodes).flatMap((node) => {
    const zone = ZoneNode.safeParse(node)
    return zone.success && zone.data.spaceRole === 'room' ? [zone.data] : []
  })
  if (level && rooms.length) {
    for (const [index, object] of objects.entries()) {
      const item = ItemNode.parse({
        parentId: level.id,
        position: centroid(rooms[(firstRoom + index) % rooms.length]!.polygon),
        // Catalog works have no Mint model yet: the default standee, as the
        // editor places it, made absolute on the deploy's public URL (Pascal
        // resolves relative paths against its own CDN). The Museums hook swaps
        // in the real model once one is generated (`upgradeDefaultModelNode`).
        asset: placeableObjectAsset({ id: object.id, name: object.name }),
      })
      nodes[item.id] = item
      level.children = [...(level.children ?? []), item.id]
    }
  }
  return map
}

/**
 * The map a museum already has, given the works it lacks. A map edited in the
 * editor is staff work: never replaced, only given the works it lacks (in the
 * rooms after the ones already used). A museum saved before maps existed gets
 * the whole scene. Undefined when the map needs no write.
 */
export function mapToWrite(storedMap: unknown, works: Work[], freshMap: () => ParsedBuildJson) {
  const existingMap = validateBuildJson(storedMap).parsed
  if (!existingMap) return freshMap()
  const placed = placedObjectIds(existingMap)
  const missing = works.filter((work) => !placed.has(work.id))
  return missing.length ? placeObjects(existingMap, missing, placed.size) : undefined
}
