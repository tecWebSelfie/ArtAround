import { Group } from 'three'
import { afterEach, describe, expect, it } from 'vitest'
import { sceneRegistry, useScene, type AnyNodeId } from '@pascal-app/core'
import { sceneMounted } from '@/features/map/lib/utils'
import { ExitEntranceDefinition } from '@/features/map-editor/museum-plugin/exit-entrance-definition'
import { ServiceDefinition } from '@/features/map-editor/museum-plugin/service-definition'

/**
 * Regression (CI, tests job on PR #60): the map editor's first save sent the
 * floor without most walls. `sceneMounted` resolved once every node had a
 * mounted object, but a wall's geometry is built later by Pascal's per-frame
 * systems, which take it off `dirtyNodes` when done; on the slow CI runner
 * the walls were still queued. The save must wait for that queue to drain.
 */

const WALL = 'wall_spec' as AnyNodeId
const initial = useScene.getState()

function mountedScene(dirty: AnyNodeId[]) {
  useScene.setState({
    nodes: { [WALL]: { id: WALL, type: 'wall' } } as never,
    dirtyNodes: new Set(dirty),
  })
  sceneRegistry.nodes.set(WALL, new Group())
}

/** Whether the promise settles within `ms` of polling time. */
async function settlesWithin(promise: Promise<unknown>, ms: number) {
  return Promise.race([
    promise.then(() => true),
    new Promise<boolean>((resolve) => setTimeout(() => resolve(false), ms)),
  ])
}

afterEach(() => {
  sceneRegistry.nodes.delete(WALL)
  useScene.setState({ nodes: initial.nodes, dirtyNodes: initial.dirtyNodes })
})

describe('waiting for the scene before collecting navigation geometry', () => {
  it('waits while a mounted wall is still queued for its geometry', async () => {
    mountedScene([WALL])
    const ready = sceneMounted(5_000)
    expect(await settlesWithin(ready, 400)).toBe(false)
    // Pascal's wall system built it and took it off the queue.
    useScene.setState({ dirtyNodes: new Set() })
    expect(await settlesWithin(ready, 400)).toBe(true)
  })

  it('resolves at once for a mounted, built scene', async () => {
    mountedScene([])
    expect(await settlesWithin(sceneMounted(5_000), 200)).toBe(true)
  })

  it('leaves the museum markers out of the queue (nothing ever clears them)', () => {
    expect(ServiceDefinition.dirtyTracking).toBe(false)
    expect(ExitEntranceDefinition.dirtyTracking).toBe(false)
  })
})
