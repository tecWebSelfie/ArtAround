import { Group } from 'three'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { sceneRegistry, useScene, type AnyNodeId, type ParsedBuildJson } from '@pascal-app/core'
import { useViewer } from '@pascal-app/viewer'
import { payloadSdk } from '@/payload-sdk'
import { saveSceneOnExit, sceneBuilt } from '@/features/map-editor/lib/save-scene'

// The viewer package can't load in Node (its files import without extensions):
// only its store's pause flag matters here.
vi.mock('@pascal-app/viewer', () => {
  const state = {
    renderPaused: false,
    setRenderPaused: (value: boolean) => {
      state.renderPaused = value
    },
  }
  return { useViewer: { getState: () => ({ ...state }) } }
})

// No request leaves the spec.
vi.mock('@/payload-sdk', () => ({ payloadSdk: { update: vi.fn(async () => ({})) } }))

/**
 * Regression: a map drawn in the editor's 2D view was saved only after a
 * minute, and never if the page was closed before. The save waits for
 * Pascal's per-frame systems to build the new surfaces, and Pascal pauses its
 * frames while the 3D view is hidden.
 */

const SLAB = 'slab_spec' as AnyNodeId
const initial = useScene.getState()

/** Pascal's frame loop: builds the queued nodes, only while not paused. */
function runFrames() {
  const timer = setInterval(() => {
    if (!useViewer.getState().renderPaused) useScene.setState({ dirtyNodes: new Set() })
  }, 20)
  return () => clearInterval(timer)
}
let stopFrames = () => {}

function drawnSlab({ paused }: { paused: boolean }) {
  useScene.setState({
    nodes: { [SLAB]: { id: SLAB, type: 'slab' } } as never,
    dirtyNodes: new Set([SLAB]),
  })
  sceneRegistry.nodes.set(SLAB, new Group())
  useViewer.getState().setRenderPaused(paused)
  stopFrames = runFrames()
}

afterEach(() => {
  stopFrames()
  sceneRegistry.nodes.delete(SLAB)
  useScene.setState({ nodes: initial.nodes, dirtyNodes: initial.dirtyNodes })
  useViewer.getState().setRenderPaused(false)
})

describe('saving a map drawn in the 2D view', () => {
  it('builds the new surface at once and pauses the hidden 3D view again', async () => {
    drawnSlab({ paused: true })
    await sceneBuilt(() => false, 1_500)
    expect(useScene.getState().dirtyNodes.size).toBe(0)
    expect(useViewer.getState().renderPaused).toBe(true)
  })

  it('leaves the 3D view drawing when it was opened meanwhile', async () => {
    drawnSlab({ paused: true })
    await sceneBuilt(() => true, 1_500)
    expect(useViewer.getState().renderPaused).toBe(false)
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
})
