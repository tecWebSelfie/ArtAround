/**
 * The two timings of a map save that depend on Pascal's 3D viewer
 * (`MapEditor`, docs/tour-navigation.md → Saving the map): waiting for the
 * scene's meshes while only the 2D plan is on screen, and the last save made
 * as the editor goes away, when those meshes are gone.
 */
import { sceneMounted } from '@/features/map/lib/utils'
import {
  encodeNavGeometry,
  type EncodedNavGeometry,
  navBuildKey,
  type NavGeometry,
} from '@/features/tour-navigation/lib/nav-geometry-codec'
import { payloadSdk } from '@/payload-sdk'
import { type ParsedBuildJson, useScene } from '@pascal-app/core'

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
    return await sceneMounted(timeoutMs)
  } finally {
    clearInterval(timer)
  }
}

/** The closing saves sent so far (`saveSceneOnExit`). */
let exitSaves = 0

/**
 * One request at a time, the closing save's too: the server reads and rewrites
 * the whole museum. `uploading` counts those not answered yet.
 */
let last: Promise<unknown> = Promise.resolve()
let uploading = 0

function updateMuseum(
  id: string,
  data: { map?: ParsedBuildJson; navGeometry?: EncodedNavGeometry },
  options?: { keepalive: boolean },
) {
  uploading += 1
  // No `select` to trim the unused reply: Payload applies it before the
  // afterChange hooks, which would then index and queue a museum without
  // its fields.
  return payloadSdk
    .update({ collection: 'museums', id, data }, options)
    .finally(() => (uploading -= 1))
}

/** How long a save waits for the scene's meshes before the map goes alone. */
const PROMPT_SAVE_MS = 3_000

/** What a save needs from the open editor (`MapEditor`). */
export type OpenEditor = {
  museumId: string
  /** False once the editor is gone: its meshes are, too. */
  isOpen: () => boolean
  /** Pascal's own loading, when it is under way. */
  loaded: () => Promise<void> | undefined
  /** Draws a frame while only the plan shows; null while no 3D scene exists. */
  drawHiddenFrame: () => (() => void) | null
  /** The walkable triangles of the mounted scene. */
  geometry: () => NavGeometry
  /** The build key the stored navmeshes come from. */
  storedKey: () => string | null
  /** New triangles reached the server, which now builds the routes. */
  onGeometrySent: (key: string) => void
}

/**
 * Saves the map as the editor's autosave asks, with its walkable triangles
 * when they changed. The map never waits for them long: while the 3D scene is
 * not built (a slow device, a model that never loads, an editor opened on the
 * 2D plan) it goes alone, so that closing the page loses nothing, and the
 * triangles follow once the scene is there. Triangles read from a scene that
 * isn't would be none, and would wipe the visitors' routes.
 *
 * `resendGeometry` on the returned save makes the next one send the triangles
 * again: their build may have failed, and only new triangles queue another.
 */
export function mapSaver(editor: OpenEditor, promptMs = PROMPT_SAVE_MS) {
  // The key last sent, starting from the stored navmeshes' one: a save that
  // matches it (no walkable surface, stair or lift changed) sends only the map.
  let sentKey: string | null | undefined
  let catchingUp = false

  // One wait at a time, shared by the saves made meanwhile: it looks at the
  // scene as it is now, whichever save started it.
  let waiting: Promise<boolean> | null = null
  const built = () => {
    waiting ??= (async () => {
      await editor.loaded()
      return sceneBuilt(() => editor.drawHiddenFrame()?.())
    })().finally(() => (waiting = null))
    return waiting
  }

  /** False when the editor closed while it queued: the closing save is newer. */
  const send = (data: Parameters<typeof updateMuseum>[1]) => {
    const before = exitSaves
    const request = last
      .catch(() => {})
      .then(async () => {
        if (exitSaves !== before) return false
        await updateMuseum(editor.museumId, data)
        return true
      })
    last = request
    return request
  }

  /** The triangles with the map they were read with, or on their own. */
  const sendGeometry = async (nodes: Record<string, unknown>, map?: ParsedBuildJson) => {
    const geometry = editor.geometry()
    sentKey ??= editor.storedKey()
    // Encoded only when the build key changed: most autosaves send the map alone.
    const key = await navBuildKey(geometry, nodes)
    const changed = key !== sentKey
    if (!changed && !map) return
    // Doors are saved as stored (the director sets them with the door
    // panel's "Open" slider), and the navmesh reads those same fields.
    const sent = await send({
      ...(map && { map }),
      ...(changed && { navGeometry: encodeNavGeometry(geometry) }),
    })
    if (!changed || !sent) return
    sentKey = key
    editor.onGeometrySent(key)
  }

  /** Sends the triangles of a map that went alone, once its scene is built. */
  const catchUp = async () => {
    const before = exitSaves
    const due = () => editor.isOpen() && exitSaves === before
    let complete = false
    // No 3D scene at all: keep waiting, there is nothing to read.
    do complete = await built()
    while (!complete && due() && !editor.drawHiddenFrame())
    // A model that never loads must not hold the routes back for good; a
    // scene without any floor by then is just not there.
    if (due() && (complete || editor.geometry().indices.length > 0)) {
      await sendGeometry(useScene.getState().nodes)
    }
  }

  const save = async (map: ParsedBuildJson) => {
    const before = exitSaves
    const inTime = await Promise.race([
      built(),
      new Promise<false>((resolve) => setTimeout(resolve, promptMs, false)),
    ])
    // The editor closed meanwhile: its last save holds a newer map, and this
    // one, sent after it, would put the older map back.
    if (exitSaves !== before) return
    if (inTime && editor.isOpen()) {
      await sendGeometry(map.nodes as Record<string, unknown>, map)
      return
    }
    await send({ map })
    if (catchingUp) return
    catchingUp = true
    // A failure waits for the next save, which finds the key still unsent.
    void catchUp()
      .catch(() => {})
      .finally(() => (catchingUp = false))
  }
  // Forgotten, the key is compared with the stored navmeshes' one again.
  return Object.assign(save, { resendGeometry: () => void (sentKey = null) })
}

/** Browsers refuse a `keepalive` request over 64 KiB; the rest is the envelope. */
const KEEPALIVE_LIMIT = 60 * 1024

/**
 * The save of unsaved edits as the editor closes: the map alone, at once.
 * The meshes are being unmounted, so waiting for them would outlive the page,
 * and after leaving by a link it would send no walkable surface at all and
 * wipe the visitors' routes. They follow at the next save in the editor,
 * whose build key then differs from the stored one.
 *
 * It doesn't wait for a save still uploading, since the page may be closing.
 * That one can finish last and put the older map back, so while the page
 * lives on (left by a link) this map is sent once more after it.
 */
export async function saveSceneOnExit(museumId: string, map: ParsedBuildJson) {
  exitSaves += 1
  // `keepalive` lets the request outlive a closed tab, when the map fits.
  const keepalive = new Blob([JSON.stringify(map)]).size <= KEEPALIVE_LIMIT
  const older = uploading > 0 ? last : null
  const now = updateMuseum(museumId, { map }, { keepalive })
  last = older ? Promise.allSettled([now, older]).then(() => updateMuseum(museumId, { map })) : now
  await last
}
