/**
 * The two timings of a map save that depend on Pascal's 3D viewer
 * (`MapEditor`, docs/tour-navigation.md → Saving the map): waiting for the
 * scene's meshes while only the 2D plan is on screen, and the last save made
 * as the editor goes away, when those meshes are gone.
 */
import { sceneMounted } from '@/features/map/lib/utils'
import { payloadSdk } from '@/payload-sdk'
import type { ParsedBuildJson } from '@pascal-app/core'
import { useViewer } from '@pascal-app/viewer'

/**
 * Waits for the scene's meshes with the 3D viewer drawing. Pascal pauses its
 * frames while only the 2D plan is on screen, and those frames build the
 * walls and slabs `sceneMounted` waits for: a map drawn in 2D was sent a
 * minute later, at the timeout, and lost if the page was closed before.
 * `view3dVisible` is read after the wait: the director may have opened the 3D
 * view meanwhile, and pausing it again would freeze it.
 */
export async function sceneBuilt(view3dVisible: () => boolean, timeoutMs?: number) {
  const { renderPaused, setRenderPaused } = useViewer.getState()
  if (!renderPaused) return sceneMounted(timeoutMs)
  setRenderPaused(false)
  try {
    await sceneMounted(timeoutMs)
  } finally {
    setRenderPaused(!view3dVisible())
  }
}

/** Browsers refuse a `keepalive` request over 64 KiB; the rest is the envelope. */
const KEEPALIVE_LIMIT = 60 * 1024

/**
 * The save of unsaved edits as the editor closes: the map alone, at once.
 * The meshes are being unmounted, so waiting for them would outlive the page,
 * and after leaving by a link it would send no walkable surface at all and
 * wipe the visitors' routes. They follow at the next save in the editor,
 * whose build key then differs from the stored one.
 */
export async function saveSceneOnExit(museumId: string, map: ParsedBuildJson) {
  // `keepalive` lets the request outlive a closed tab, when the map fits.
  const keepalive = new Blob([JSON.stringify(map)]).size <= KEEPALIVE_LIMIT
  await payloadSdk.update({ collection: 'museums', id: museumId, data: { map } }, { keepalive })
}
