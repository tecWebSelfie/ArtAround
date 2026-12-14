/**
 * Tour navigation: collects the meshes the saved visitor navmeshes are built from,
 * walking the scene Pascal has mounted (map editor, on save). Mirrors the rules of
 * `@pascal-app/viewer`'s collider builder: re-compare it on every Pascal upgrade.
 * Browser-only (Three.js meshes); int specs inject a `NavScene` (tests/int/nav-scene.ts).
 */

import {
  nodeRegistry,
  sceneRegistry,
  stairFootprintAABB,
  useScene,
  type AnyNode,
  type AnyNodeId,
  type DoorNode,
  type StairNode,
} from '@pascal-app/core'
import { BoxGeometry, BufferGeometry, Material, Mesh, Object3D } from 'three'

import { isDoorNode, isDoorOpen } from './doors'
import { levelOf } from '@/features/map/lib/levels'

/**
 * The geometry the saved visitor navmeshes are built from, read from the
 * scene Pascal has mounted. Pascal 1.0.4 collected it inside its walkthrough
 * collider (`buildFirstPersonColliderWorldFromRegistry`, which we patched to
 * hand out the per-node meshes); since 1.1.1 that code is private to
 * `@pascal-app/viewer`, so this walks the public registries instead
 * (`sceneRegistry`, `nodeRegistry`, `useScene`) and follows the same rules
 * as `@pascal-app/viewer`'s `dist/components/viewer/first-person/
 * build-collider-world.js` (checked against 1.1.6: compare it on upgrades):
 *
 * - Nodes: the `structure` and `furnish` categories, except ceilings (a mount
 *   surface, not a floor), elevators, stairs and hidden nodes. Windows and doors
 *   marked `openingKind: 'opening'` are bare holes and add nothing.
 * - Meshes: each node's visible meshes (a wall's whatever its material, see
 *   below), down to (not into) a child node that is itself collected; no
 *   `cutout`/`collision-mesh` helpers, no hidden subtrees, no procedural
 *   rest pose or moving parts.
 * - Doors: not the frame and leaf meshes, but one box standing in the
 *   doorway while the STORED door is closed (see `isDoorOpen`), nothing when
 *   it is open. Pascal's own collider poses the leaf by the transient
 *   Open/Close preview (`useInteractive.doors`); the navmesh must follow the
 *   saved door instead, which the director sets with the door panel's
 *   "Open" slider, so that preview is never read here.
 * - Stairs (our rule, not Pascal's collider's): no walkable flight, only a box
 *   over the stair's footprint on its own floor, so nobody is routed under
 *   it. Stairs and lifts join the floors as off-mesh connections instead
 *   (`floor-connections.ts`), added to each mesh after generation.
 * - Not collected, on purpose: the site ground (a 2 km slab that would make
 *   everything walkable) and the walkthrough's spawn and BVH.
 *
 * The meshes are returned unmerged: `navcat/three`'s `getPositionsAndIndices`
 * applies each one's world transform.
 */

const SKIPPED_MESH_NAMES = new Set(['cutout', 'collision-mesh'])
const COLLIDER_NODE_CATEGORIES = new Set(['structure', 'furnish'])
const DEDICATED_COLLIDER_NODE_TYPES = new Set<string>(['elevator', 'stair', 'stair-segment'])

/**
 * How tall a stair's obstacle stands: enough to stop a walker, low enough
 * that its top is an island no stair end or floor reaches (as in
 * `map-nav-geometry.ts`).
 */
const STAIR_OBSTACLE_HEIGHT = 1.2

/** Pascal's `DOOR_LEAF_COLLIDER_DEPTH`: a closed leaf blocks as a slab 6 cm thick. */
const DOOR_LEAF_COLLIDER_DEPTH = 0.06

/** What the traversal reads of a mounted scene: the test seam for int specs. */
export type NavScene = {
  /** Scene graph by node id (`useScene`). */
  nodes: Readonly<Record<string, AnyNode>>
  /** The mounted object of each node id (`sceneRegistry.nodes`). */
  objects: ReadonlyMap<string, Object3D>
  /** How a node kind is classified (`nodeRegistry`). */
  definitionOf: (type: string) => { category?: string; surfaceRole?: string } | undefined
}

export type NavGeometry = {
  meshes: Mesh[]
  /** Frees the door boxes this extraction created (the node meshes are Pascal's own). */
  dispose: () => void
}

/** The scene Pascal has mounted right now. */
function mountedNavScene(): NavScene {
  return {
    nodes: useScene.getState().nodes,
    objects: sceneRegistry.nodes,
    definitionOf: (type) => nodeRegistry.get(type),
  }
}

function isMesh(object: Object3D): object is Mesh {
  return 'isMesh' in object && (object as Mesh).isMesh === true
}

/**
 * An invisible ancestor hides its whole subtree at render time even when the
 * object's own flag is on (a roof keeps stale, uncut segments inside a hidden
 * wrapper): navigation must match what is drawn.
 */
function isEffectivelyVisible(object: Object3D) {
  for (let current: Object3D | null = object; current; current = current.parent) {
    if (!current.visible) return false
  }
  return true
}

function isVisibleMaterial(material: Material | Material[]) {
  return Array.isArray(material) ? material.some((entry) => entry.visible) : material.visible
}

function isCollectedNode(node: AnyNode, scene: NavScene) {
  if (node.visible === false || DEDICATED_COLLIDER_NODE_TYPES.has(node.type)) return false
  const definition = scene.definitionOf(node.type)
  if (definition?.surfaceRole === 'ceiling') return false
  if (!COLLIDER_NODE_CATEGORIES.has(definition?.category ?? '')) return false

  // Bare openings (no leaf, no pane) and doors with nothing in them.
  if (node.type === 'window') return node.openingKind !== 'opening'
  if (isDoorNode(node)) {
    return (
      node.openingKind !== 'opening' &&
      node.segments.some((segment: { type: string }) => segment.type !== 'empty')
    )
  }
  return true
}

/**
 * A closed door's blocking box, in world space: the leaf's size (the door
 * less its frame) and Pascal's leaf depth, centred in the doorway below the
 * lintel as Pascal's collider poses the leaf at swing 0.
 */
function closedDoorLeaf(root: Object3D, node: DoorNode) {
  const width = node.width - 2 * node.frameThickness
  const height = node.height - node.frameThickness
  // Negated so a missing field (NaN) adds no box either.
  const hasSize = width > 0 && height > 0
  if (!hasSize) return null

  root.updateWorldMatrix(true, false)
  const geometry = new BoxGeometry(width, height, DOOR_LEAF_COLLIDER_DEPTH)
  geometry.translate(0, -node.frameThickness / 2, 0)
  // The box is a world-space mesh at identity, like Pascal's own door leaf.
  geometry.applyMatrix4(root.matrixWorld)
  return new Mesh(geometry)
}

/**
 * A box over a stair's plan footprint, standing on its level, in world space:
 * the footprint is in the level's frame, which the level's mounted group
 * places (building position, storey height).
 */
function stairObstacle(stair: StairNode, scene: NavScene) {
  const levelId = levelOf(scene.nodes, stair.id)
  const level = levelId ? scene.objects.get(levelId) : undefined
  const box = stairFootprintAABB(stair, scene.nodes as Record<string, AnyNode>)
  if (!level || !box) return null
  level.updateWorldMatrix(true, false)
  const geometry = new BoxGeometry(
    box.maxX - box.minX,
    STAIR_OBSTACLE_HEIGHT,
    box.maxZ - box.minZ,
  ).translate((box.minX + box.maxX) / 2, STAIR_OBSTACLE_HEIGHT / 2, (box.minZ + box.maxZ) / 2)
  geometry.applyMatrix4(level.matrixWorld)
  return new Mesh(geometry)
}

/** Collects the navigation meshes of `scene` (the mounted scene by default). */
export function collectNavGeometry(scene: NavScene = mountedNavScene()): NavGeometry {
  const meshes: Mesh[] = []
  const owned: BufferGeometry[] = []

  const collectedIds = new Set<string>()
  const idOfObject = new Map<Object3D, string>()
  for (const [id, object] of scene.objects) {
    idOfObject.set(object, id)
    const node = scene.nodes[id as AnyNodeId]
    if (node && isCollectedNode(node, scene)) collectedIds.add(id)
  }

  // The visible meshes of one node, stopping at the other collected nodes it
  // holds. `keepHiddenMaterial` (a wall's) holds for the node's own meshes
  // only, not for an uncollected node mounted inside it (a bare-opening door).
  const visited = new WeakSet<Object3D>()
  const visit = (object: Object3D, keepHiddenMaterial: boolean) => {
    if (visited.has(object)) return
    visited.add(object)

    // An idle procedural joint tree draws a merged rest pose that already
    // holds its moving parts; its hidden "split" group holds the same static
    // parts without them, and is the one that counts.
    if (object.userData.pascalProceduralRest) return
    if (!object.visible && !object.userData.pascalProceduralSplit) return
    if (object.userData.proceduralMotion) return

    if (
      isMesh(object) &&
      (keepHiddenMaterial || isVisibleMaterial(object.material)) &&
      !SKIPPED_MESH_NAMES.has(object.name)
    ) {
      meshes.push(object)
    }

    for (const child of object.children) {
      const childId = idOfObject.get(child)
      if (childId && collectedIds.has(childId)) continue
      visit(child, keepHiddenMaterial && !childId)
    }
  }

  for (const id of collectedIds) {
    const node = scene.nodes[id as AnyNodeId]
    const root = scene.objects.get(id)
    if (!node || !root || !isEffectivelyVisible(root)) continue

    if (isDoorNode(node)) {
      // Only the stored door counts: open lets visitors through.
      if (isDoorOpen(node)) continue
      const leaf = closedDoorLeaf(root, node)
      if (leaf) {
        meshes.push(leaf)
        owned.push(leaf.geometry)
      }
      continue
    }

    root.updateWorldMatrix(true, true)
    // A wall is hidden by its material, not its visibility, whenever the wall
    // mode (cutaway, translucent, down) or a selection hides it in the editor:
    // a wall hidden for the view still stands, so it must not leave the navmesh.
    visit(root, node.type === 'wall')
  }

  for (const node of Object.values(scene.nodes)) {
    if (node.type !== 'stair' || node.visible === false) continue
    const obstacle = stairObstacle(node as StairNode, scene)
    if (obstacle) {
      meshes.push(obstacle)
      owned.push(obstacle.geometry)
    }
  }

  return { meshes, dispose: () => owned.forEach((geometry) => geometry.dispose()) }
}
