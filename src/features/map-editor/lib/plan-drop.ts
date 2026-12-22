/**
 * Keeps what the staff drags on the map editor's 2D plan where they drop it.
 *
 * Pascal mounts two movers for a drag, one per view, and both hear the
 * release. The 3D one lives on behind the plan: it saw no movement in its own
 * view, so it ended the move first and the marker went back to its place.
 */
import { useEditor } from '@pascal-app/editor'

/**
 * Tells the 3D mover, before it hears it, that a release over the plan is not
 * its own: it only answers while `placementDragMode` is set, which the plan's
 * mover doesn't read. Returns the cleanup.
 */
export function keepPlanDrops() {
  const onRelease = (event: PointerEvent) => {
    const { placementDragMode, setPlacementDragMode } = useEditor.getState()
    const overPlan = (event.target as Element | null)?.closest?.('[data-pascal-viewer-2d]')
    if (placementDragMode && overPlan) setPlacementDragMode(false)
  }
  // Capture: Pascal listens in the bubble phase.
  window.addEventListener('pointerup', onRelease, true)
  return () => window.removeEventListener('pointerup', onRelease, true)
}
