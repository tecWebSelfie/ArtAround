// @vitest-environment jsdom
/**
 * Regression: on the 2D plan of an upper floor an object landed metres away
 * from the click, along the hidden 3D camera's slanted ray. Runs Pascal's own
 * pointer solve on an event of the plan.
 */
import { emitter, sceneRegistry, type GridEvent } from '@pascal-app/core'
import { Object3D, PerspectiveCamera, type Ray } from 'three'
import { afterEach, expect, it, vi } from 'vitest'
import { aimPlanPointer } from '@/features/map-editor/lib/plan-aim'
import { resolvePointerSupportSurface } from '../../node_modules/@pascal-app/editor/src/components/tools/shared/pointer-support-cap'

vi.mock('@pascal-app/viewer', () => ({
  setSurfaceRaycastLayers: () => {},
  useViewer: { getState: () => ({ selection: { levelId: 'level_up', buildingId: null } }) },
}))

let stop: (() => void) | undefined
afterEach(() => stop?.())

it('places at the clicked point of an upper floor', () => {
  // An upper floor 2.5 m up; the plan reports its points at the ground's height.
  const level = new Object3D()
  level.position.y = 2.5
  level.updateMatrixWorld()
  sceneRegistry.nodes.set('level_up', level)
  const camera = new PerspectiveCamera()
  camera.position.set(10, 10, 10)
  camera.updateMatrixWorld()

  document.body.innerHTML = '<div data-pascal-viewer-2d><svg id="plan"></svg></div>'
  const nativeEvent = { target: document.getElementById('plan') }

  stop = aimPlanPointer()
  let landed: readonly number[] | null | undefined
  const tool = (event: GridEvent) => {
    landed = resolvePointerSupportSurface(camera, event.position, {
      pointerRay: (event.nativeEvent as unknown as { ray?: Ray }).ray,
    })?.worldPoint
  }
  emitter.on('grid:move', tool)
  emitter.emit('grid:move', { position: [3, 0, 1], localPosition: [3, 0, 1], nativeEvent } as never)
  emitter.off('grid:move', tool)

  expect(landed?.[0]).toBeCloseTo(3)
  expect(landed?.[2]).toBeCloseTo(1)
})
