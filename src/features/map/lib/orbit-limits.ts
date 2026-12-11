import type { CameraControlsImpl } from '@react-three/drei'
import type { Box3 } from 'three'

/**
 * The steepest the visitor map's camera may tilt from straight down: just
 * short of the horizon, so it can look across a hall but never up from
 * below the floor.
 */
export const MAX_MAP_POLAR = Math.PI / 2 - 0.05

/**
 * Keeps the museum map's camera above the museum's floor (`MapViewer`).
 *
 * Capping the tilt alone is not enough: a vertical pan moves the orbit centre
 * too, and a centre sunk under the floor puts the camera there with it. So
 * the centre is also held inside the museum's bounds (which also stops a pan
 * into the void around the building); with the centre at the floor or above
 * and the camera above the centre, the camera stays above the floor.
 */
export function keepCameraAboveFloor(controls: CameraControlsImpl, bounds: Box3) {
  controls.maxPolarAngle = MAX_MAP_POLAR
  controls.setBoundary(bounds)
}
