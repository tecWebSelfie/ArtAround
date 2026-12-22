// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { keepPlanDrops } from '@/features/map-editor/lib/plan-drop'

/**
 * Regression: a marker dragged on the 2D plan went back to its place when it
 * was dropped. Pascal's 3D move tool, still mounted behind the plan, hears
 * the release too; it saw no movement in its own view and ended the move
 * before the plan could keep it.
 */

// The part of the editor's store a drag uses.
const editor = vi.hoisted(() => {
  const state = {
    placementDragMode: false,
    setPlacementDragMode: (on: boolean) => void (state.placementDragMode = on),
  }
  return state
})
vi.mock('@pascal-app/editor', () => ({ useEditor: { getState: () => editor } }))

/** Pascal's `onPlacementDragPointerUp` (move-registry-node-tool.tsx). */
const endMove = vi.fn()
const sceneTool = () => {
  if (editor.placementDragMode) endMove()
}

let stop: () => void
beforeEach(() => {
  document.body.innerHTML =
    '<div data-pascal-viewer-2d><svg id="plan"></svg></div><div id="scene"></div>'
  endMove.mockClear()
  editor.placementDragMode = true
  window.addEventListener('pointerup', sceneTool)
  stop = keepPlanDrops()
})
afterEach(() => {
  stop()
  window.removeEventListener('pointerup', sceneTool)
})

const release = (id: string) =>
  document.getElementById(id)!.dispatchEvent(new Event('pointerup', { bubbles: true }))

it('leaves a drop on the plan to the plan', () => {
  release('plan')
  expect(endMove).not.toHaveBeenCalled()
})

it('leaves a drop anywhere else to the 3D tool', () => {
  release('scene')
  expect(endMove).toHaveBeenCalledOnce()
})
