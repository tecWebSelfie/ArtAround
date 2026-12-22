/**
 * Puts an object dropped on the map editor's 2D plan where the staff clicked.
 *
 * Pascal's object placement follows the ray from the 3D camera through the
 * pointer. A click on the plan has no such ray, so Pascal draws one from the
 * hidden 3D camera: wherever the floor in hand isn't at the plan's height
 * (every upper floor) that slanted ray lands metres away from the click.
 */
import { emitter, type GridEvent } from '@pascal-app/core'
import { Ray, Vector3 } from 'three'

/** Above any surface of a floor, so the ray meets them all from the top. */
const ABOVE = 100

/** Looks straight down at the point, as the plan does. */
function lookDown({ position, nativeEvent }: GridEvent) {
  // Plan events carry the browser's own event; the 3D view's have their ray.
  const pointer = nativeEvent as unknown as { target?: Element | null; ray?: Ray }
  if (pointer.ray || !pointer.target?.closest?.('[data-pascal-viewer-2d]')) return
  const [x, y, z] = position
  pointer.ray = new Ray(new Vector3(x, y + ABOVE, z), new Vector3(0, -1, 0))
}

/**
 * Gives the plan's pointer events their ray before the tools hear them (they
 * subscribe when picked, after the editor has mounted). Returns the cleanup.
 */
export function aimPlanPointer() {
  emitter.on('grid:move', lookDown)
  emitter.on('grid:click', lookDown)
  return () => {
    emitter.off('grid:move', lookDown)
    emitter.off('grid:click', lookDown)
  }
}
