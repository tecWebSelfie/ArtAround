/**
 * Navigation-mesh helpers for the mounted Pascal scene: wait for it to be fully
 * mounted (`sceneMounted`), collect the walkable triangles the map editor
 * sends with each save (`museumNavGeometry`; the server builds the navmeshes
 * from them, `buildMuseumNavMeshes`), and build the visitor navmeshes in
 * place (the specs). Client-only: reads Pascal's live scene registry.
 */

import {
  museumNavMeshOptions,
  wheelchairNavMeshOptions,
  type MuseumNavMeshProfile,
} from '@/features/tour-navigation/lib/navmesh-options'
import { generateSoloNavMesh, type SoloNavMeshInput } from 'navcat/blocks'

import { visitorNavMeshes } from '@/features/tour-navigation/lib/visitor-navmeshes'
import { collectNavGeometry, type NavScene } from '@/features/tour-navigation/lib/nav-geometry'
import { nodeRegistry, sceneRegistry, useScene } from '@pascal-app/core'
import { getPositionsAndIndices } from 'navcat/three'
import type { NavGeometry } from '@/features/tour-navigation/lib/nav-geometry-codec'

/**
 * Extracts the navigation geometry of the mounted scene (`nav-geometry.ts`:
 * the stored doors, not Pascal's Open/Close preview), then lets the caller
 * build one or both saved visitor profiles from those same triangles.
 * `scene` is the seam for specs: a fake registry instead of the mounted one.
 */
function fromNavScene<T>(
  scene: NavScene | undefined,
  build: (input: SoloNavMeshInput) => T,
): T | null {
  const { meshes, dispose } = collectNavGeometry(scene)
  try {
    if (meshes.length === 0) return null

    const [positions, indices] = getPositionsAndIndices(meshes)
    return build({ indices, positions })
  } finally {
    dispose()
  }
}

/**
 * True for the kinds Pascal's `NodeRenderer` never mounts, such as the
 * `floor-opening` it keeps in the slab over each stair and lift. A kind not
 * registered yet is not one of them: its plugin may still be loading.
 */
function drawsNothing(kind: string) {
  const definition = nodeRegistry.get(kind)
  return definition !== undefined && !definition.renderer && !definition.geometry
}

/**
 * Resolves once Pascal has mounted every node of the loaded scene (true), or
 * after `timeoutMs` (false). Navigation geometry is read from the mounted meshes, and the
 * editor's own "scene ready" signal is not enough: when rendering is slow,
 * Pascal hides its loader after a fixed timeout with walls and slabs still
 * unmounted, and a save then would replace the museum's paths with an empty
 * navmesh. Polled on a timer, not on animation frames, which starve exactly
 * when mounting is slow.
 *
 * Mounted is not built: a wall's mesh is mounted first and its geometry is
 * made later by Pascal's per-frame systems, which take the node off
 * `dirtyNodes` once done. On a slow machine (CI) the walls were still queued
 * when every node was mounted, and the save sent the floor without most walls.
 * So it also waits for that queue to drain; kinds nothing rebuilds opt out
 * with `dirtyTracking: false` (the museum markers), or it never would.
 * Kinds that draw nothing are not waited for either (`drawsNothing`).
 */
export function sceneMounted(timeoutMs = 60_000) {
  const mounted = () => {
    const { nodes, dirtyNodes } = useScene.getState()
    return (
      dirtyNodes.size === 0 &&
      Object.values(nodes).every(
        ({ id, type }) => sceneRegistry.nodes.has(id) || drawsNothing(type),
      )
    )
  }
  const deadline = Date.now() + timeoutMs
  return new Promise<boolean>((resolve) => {
    const check = () => {
      const done = mounted()
      if (done || Date.now() > deadline) resolve(done)
      else setTimeout(check, 100)
    }
    check()
  })
}

/**
 * The walkable triangles of the mounted scene, which the map editor sends
 * with a save (`encodeNavGeometry`); none for a scene with nothing to walk on.
 */
export function museumNavGeometry(scene?: NavScene): NavGeometry {
  return (
    fromNavScene(scene, ({ positions, indices }) => ({
      positions: Float32Array.from(positions),
      indices: Uint32Array.from(indices),
    })) ?? { positions: new Float32Array(), indices: new Uint32Array() }
  )
}

/**
 * Both visitor profiles built in place from one extraction, floors joined
 * (`visitorNavMeshes`): what the server's job builds from the triangles the
 * editor sends, for the specs that drive a scene directly.
 */
export function generateMuseumNavMeshesFromSceneRegistry(scene?: NavScene) {
  const nodes = scene?.nodes ?? useScene.getState().nodes
  return fromNavScene(scene, (input) => visitorNavMeshes(input, nodes))
}

export function generateNavMeshFromSceneRegistry(
  scene?: NavScene,
  profile: MuseumNavMeshProfile = 'pedestrian',
) {
  const options = profile === 'wheelchair' ? wheelchairNavMeshOptions : museumNavMeshOptions
  return fromNavScene(scene, (input) => generateSoloNavMesh(input, options).navMesh)
}
