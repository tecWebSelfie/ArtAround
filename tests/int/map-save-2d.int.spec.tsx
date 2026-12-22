import { useFrame } from '@react-three/fiber'
import ReactThreeTestRenderer from '@react-three/test-renderer'
import { createRef } from 'react'
import { Group } from 'three'
import { afterEach, expect, it, vi } from 'vitest'
import { sceneRegistry, useScene, type AnyNodeId, type ParsedBuildJson } from '@pascal-app/core'
import { payloadSdk } from '@/payload-sdk'
import { HiddenSceneFrames } from '@/features/map-editor/components/HiddenSceneFrames'
import { saveSceneOnExit, sceneBuilt } from '@/features/map-editor/lib/save-scene'

// No request leaves the spec.
vi.mock('@/payload-sdk', () => ({ payloadSdk: { update: vi.fn(async () => ({})) } }))

/**
 * Regression: a map drawn in the editor's 2D view was saved only after a
 * minute, and never if the page was closed before. The save waits for
 * Pascal's per-frame systems to build the new surfaces, and Pascal draws no
 * frame while the 3D view is hidden.
 */

const SLAB = 'slab_spec' as AnyNodeId
const initial = useScene.getState()

/** Pascal's slab system: takes the queued nodes in the next frame. */
function SlabSystem() {
  useFrame(() => useScene.setState({ dirtyNodes: new Set() }))
  return null
}

function drawSlab() {
  useScene.setState({
    nodes: { [SLAB]: { id: SLAB, type: 'slab' } } as never,
    dirtyNodes: new Set([SLAB]),
  })
  sceneRegistry.nodes.set(SLAB, new Group())
}

afterEach(() => {
  sceneRegistry.nodes.delete(SLAB)
  useScene.setState({ nodes: initial.nodes, dirtyNodes: initial.dirtyNodes })
})

it('builds a surface drawn in 2D without waiting for the 3D view', async () => {
  const drawRef = createRef<(() => void) | null>()
  // The test renderer draws no frame by itself, like the paused viewer.
  const scene = await ReactThreeTestRenderer.create(
    <>
      <SlabSystem />
      <HiddenSceneFrames drawRef={drawRef as never} />
    </>,
  )
  drawSlab()
  await sceneBuilt(() => drawRef.current?.(), 1_500)
  expect(useScene.getState().dirtyNodes.size).toBe(0)
  await scene.unmount()
  expect(drawRef.current).toBeNull()
})

it('sends the map alone, at once, as the editor closes', async () => {
  // The meshes are gone: waiting for them would lose the edit.
  useScene.setState({ nodes: { [SLAB]: { id: SLAB, type: 'slab' } } as never })
  const map = { nodes: {}, rootNodeIds: [] } as unknown as ParsedBuildJson
  await saveSceneOnExit('museum-1', map)
  expect(payloadSdk.update).toHaveBeenCalledExactlyOnceWith(
    { collection: 'museums', id: 'museum-1', data: { map } },
    { keepalive: true },
  )
})
