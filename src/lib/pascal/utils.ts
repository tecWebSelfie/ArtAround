import {
  museumNavMeshOptions,
  wheelchairNavMeshOptions,
  type MuseumNavMeshProfile,
} from './navmesh-options'
import { DEFAULT_QUERY_FILTER, findPath, type Vec3 } from 'navcat'
import { generateSoloNavMesh, type SoloNavMeshInput } from 'navcat/blocks'

import { collectNavGeometry, type NavScene } from './nav-geometry'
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

/** Generate both visitor profiles from one extraction of Pascal navigation geometry. */
export function generateMuseumNavMeshesFromSceneRegistry(scene?: NavScene) {
  return fromNavScene(scene, (input) => ({
    pedestrian: generateSoloNavMesh(input, museumNavMeshOptions).navMesh,
    wheelchair: generateSoloNavMesh(input, wheelchairNavMeshOptions).navMesh,
  }))
}

export function generateNavMeshFromSceneRegistry(
  scene?: NavScene,
  profile: MuseumNavMeshProfile = 'pedestrian',
) {
  const options = profile === 'wheelchair' ? wheelchairNavMeshOptions : museumNavMeshOptions
  return fromNavScene(scene, (input) => generateSoloNavMesh(input, options).navMesh)
}

export function exportMapNavMeshJson(scene?: NavScene) {
  return JSON.stringify(generateNavMeshFromSceneRegistry(scene))
}

export function pascalFindPath(
  scene: NavScene,
  start: Vec3,
  end: Vec3,
  halfExtents: Vec3 = [0.5, 0.5, 0.5],
) {
  const navMesh = generateNavMeshFromSceneRegistry(scene)

  if (!navMesh) {
    console.error('Failed to generate navmesh from scene registry, cannot find map path.')
    return
  }

  /* find a path */
  const pathFindingResult = findPath(navMesh, start, end, halfExtents, DEFAULT_QUERY_FILTER)

  console.log(
    'path:',
    pathFindingResult.path.map((p) => p.position),
  )
}
