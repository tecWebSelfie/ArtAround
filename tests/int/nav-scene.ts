import type { AnyNode } from '@pascal-app/core'
import { Group, Mesh, type Object3D } from 'three'
import type { NavScene } from '@/features/tour-navigation/lib/nav-geometry'

/**
 * A fake mounted scene for the navigation-geometry specs: what the real
 * registries hold (`useScene` nodes, `sceneRegistry` objects, `nodeRegistry`
 * categories), without mounting Pascal. Categories are the built-in kinds'.
 */
const CATEGORIES: Record<string, { category: string; surfaceRole?: string }> = {
  slab: { category: 'structure' },
  wall: { category: 'structure' },
  door: { category: 'structure' },
  window: { category: 'structure' },
  item: { category: 'furnish' },
  elevator: { category: 'structure' },
  ceiling: { category: 'structure', surfaceRole: 'ceiling' },
  site: { category: 'site' },
}

export type NavEntry = {
  /** The stored node: `{ type }` is enough for a plain structure node. */
  node: Record<string, unknown> & { type: string }
  object: Object3D
}

export function navScene(entries: Record<string, NavEntry>): NavScene {
  return {
    nodes: Object.fromEntries(
      Object.entries(entries).map(([id, { node }]) => [id, { id, visible: true, ...node }]),
    ) as unknown as Record<string, AnyNode>,
    objects: new Map(Object.entries(entries).map(([id, { object }]) => [id, object])),
    definitionOf: (type) => CATEGORIES[type],
  }
}

/** A node whose object is `mesh` alone, wrapped like Pascal's node groups. */
export function nodeOf(type: string, ...meshes: Mesh[]): NavEntry {
  const object = new Group()
  object.add(...meshes)
  return { node: { type }, object }
}
