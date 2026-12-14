/**
 * Navigation-mesh helpers for the mounted Pascal scene: wait for it to be fully
 * mounted (`sceneMounted`) and generate the visitor navmeshes saved by the map
 * editor (`MapEditor`). Client-only: reads Pascal's live scene registry.
 */

import {
  museumNavMeshOptions,
  wheelchairNavMeshOptions,
  type MuseumNavMeshProfile,
} from '@/features/tour-navigation/lib/navmesh-options'
import { generateSoloNavMesh, type SoloNavMeshInput } from 'navcat/blocks'

import { addFloorConnections } from '@/features/tour-navigation/lib/floor-connections'
import { collectNavGeometry, type NavScene } from '@/features/tour-navigation/lib/nav-geometry'
import { sceneRegistry, useScene } from '@pascal-app/core'
import { getPositionsAndIndices } from 'navcat/three'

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
 * Resolves once Pascal has mounted every node of the loaded scene, or after
 * `timeoutMs`. Navigation geometry is read from the mounted meshes, and the
 * editor's own "scene ready" signal is not enough: when rendering is slow,
 * Pascal hides its loader after a fixed timeout with walls and slabs still
 * unmounted, and a save then would replace the museum's paths with an empty
 * navmesh. Polled on a timer, not on animation frames, which starve exactly
 * when mounting is slow.
 */
export function sceneMounted(timeoutMs = 60_000) {
  const mounted = () =>
    Object.keys(useScene.getState().nodes).every((id) => sceneRegistry.nodes.has(id))
  const deadline = Date.now() + timeoutMs
  return new Promise<void>((resolve) => {
    const check = () =>
      mounted() || Date.now() > deadline ? resolve() : void setTimeout(check, 100)
    check()
  })
}

/**
 * Generate both visitor profiles from one extraction of Pascal navigation
 * geometry, then join their floors: stairs and lifts for walkers, lifts only
 * for wheelchairs (`floor-connections.ts`; each floor is an island until
 * then). This is what the editor saves.
 */
export function generateMuseumNavMeshesFromSceneRegistry(scene?: NavScene) {
  const nodes = scene?.nodes ?? useScene.getState().nodes
  return fromNavScene(scene, (input) => {
    const pedestrian = generateSoloNavMesh(input, museumNavMeshOptions).navMesh
    const wheelchair = generateSoloNavMesh(input, wheelchairNavMeshOptions).navMesh
    addFloorConnections(pedestrian, nodes)
    addFloorConnections(wheelchair, nodes, { stairs: false })
    return { pedestrian, wheelchair }
  })
}

export function generateNavMeshFromSceneRegistry(
  scene?: NavScene,
  profile: MuseumNavMeshProfile = 'pedestrian',
) {
  const options = profile === 'wheelchair' ? wheelchairNavMeshOptions : museumNavMeshOptions
  return fromNavScene(scene, (input) => generateSoloNavMesh(input, options).navMesh)
}
