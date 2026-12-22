/**
 * The two timings of a map save that depend on Pascal's 3D viewer
 * (`MapEditor`, docs/tour-navigation.md → Saving the map): waiting for the
 * scene's meshes while only the 2D plan is on screen, and the last save made
 * as the editor goes away, when those meshes are gone.
 */
import { sceneMounted } from '@/features/map/lib/utils'
import { payloadSdk } from '@/payload-sdk'
import type { ParsedBuildJson } from '@pascal-app/core'

/** How often the hidden viewer draws while a save waits for it. */
const HIDDEN_FRAME_MS = 50

/**
 * Waits for the scene's meshes. Pascal pauses the 3D viewer's frames while
 * only the 2D plan is on screen, and those frames build the walls and slabs
 * `sceneMounted` waits for: a map drawn in 2D was sent a minute later, at the
 * timeout, and lost if the page was closed before. `drawHiddenFrame`
 * (`HiddenSceneFrames`) draws one frame when the viewer is paused.
 */
export async function sceneBuilt(drawHiddenFrame: () => void, timeoutMs?: number) {
  const timer = setInterval(drawHiddenFrame, HIDDEN_FRAME_MS)
  try {
    await sceneMounted(timeoutMs)
  } finally {
    clearInterval(timer)
  }
}

/** The closing saves sent so far (`saveSceneOnExit`). */
let exitSaves = 0

/**
 * Runs a save's wait and tells whether the save is still due: not if the
 * editor closed meanwhile, since its last save holds a newer map and this one,
 * sent after it, would put the older map back.
 */
export async function untilClosed(wait: () => Promise<void>) {
  const before = exitSaves
  await wait()
  return exitSaves === before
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
  exitSaves += 1
  // `keepalive` lets the request outlive a closed tab, when the map fits.
  const keepalive = new Blob([JSON.stringify(map)]).size <= KEEPALIVE_LIMIT
  await payloadSdk.update({ collection: 'museums', id: museumId, data: { map } }, { keepalive })
}
