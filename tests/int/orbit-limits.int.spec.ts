// @vitest-environment jsdom
// drei re-exports the camera-controls class its <CameraControls> wraps.
import { CameraControlsImpl as CameraControls } from '@react-three/drei'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { keepCameraAboveFloor } from '@/features/map/lib/orbit-limits'

/**
 * Regression: during a visit the visitor could orbit (or pan) the museum map's
 * camera under the floor and look at the museum from below. The real
 * camera-controls used by drei's `<CameraControls>` must keep the camera above
 * the lowest floor of the museum's bounds, however far it is dragged.
 */
CameraControls.install({ THREE })

/** A museum 12 × 3 × 8 m standing on the floor at y 0. */
const museum = new THREE.Box3(new THREE.Vector3(0, 0, 0), new THREE.Vector3(12, 3, 8))

function mapControls() {
  const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 1000)
  const controls = new CameraControls(camera, document.createElement('div'))
  // Framed as `MapViewer` frames the museum: from above, looking at its centre.
  void controls.setLookAt(20, 20, 20, 6, 0, 4, false)
  keepCameraAboveFloor(controls, museum)
  controls.update(0)
  return { camera, controls }
}

describe('keepCameraAboveFloor', () => {
  it('stops an orbit that would tilt the camera under the floor', () => {
    const { camera, controls } = mapControls()
    // A long vertical drag: far more than the half turn down to the floor.
    void controls.rotate(0, Math.PI, false)
    controls.update(0)
    expect(camera.position.y).toBeGreaterThan(museum.min.y)
  })

  it('stops a pan that would sink the orbit centre (and the camera) under the floor', () => {
    const { camera, controls } = mapControls()
    // Tilted down to the limit, then panned far towards the bottom of the screen.
    void controls.rotate(0, Math.PI, false)
    void controls.truck(0, 200, false)
    controls.update(0)
    expect(camera.position.y).toBeGreaterThan(museum.min.y)
  })
})
