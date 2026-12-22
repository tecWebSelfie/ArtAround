import { Group } from 'three'
import { afterEach, describe, expect, it } from 'vitest'
import {
  FloorOpeningNode,
  loadPlugin,
  sceneRegistry,
  useScene,
  type AnyNodeDefinition,
  type AnyNodeId,
} from '@pascal-app/core'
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

  /**
   * Regression: every save of a museum with stairs or a lift waited for the
   * whole timeout (60 s), and leaving the editor before lost the edit. Pascal
   * cuts the slabs there with `floor-opening` nodes, which draw nothing and so
   * never mount.
   */
  it("doesn't wait for kinds that draw nothing (the opening over a stair)", async () => {
    // Pascal's own definition, less its floor plan: no `renderer`, no `geometry`
    // (`@pascal-app/nodes` itself doesn't load outside a bundler).
    await loadPlugin({
      id: 'spec:floor-opening',
      apiVersion: 1,
      nodes: [
        {
          kind: 'floor-opening',
          schemaVersion: 1,
          schema: FloorOpeningNode,
          category: 'structure',
          defaults: () => ({}),
          capabilities: {},
          dirtyTracking: false,
        } as unknown as AnyNodeDefinition,
      ],
    })
    mountedScene([])
    const opening = 'floor-opening_spec' as AnyNodeId
    useScene.setState({
      nodes: {
        ...useScene.getState().nodes,
        [opening]: { id: opening, type: 'floor-opening' },
      } as never,
    })
    expect(await settlesWithin(sceneMounted(5_000), 200)).toBe(true)
    // A kind that is drawn is still waited for.
    sceneRegistry.nodes.delete(WALL)
    expect(await settlesWithin(sceneMounted(1_000), 400)).toBe(false)
  })

  it('leaves the museum markers out of the queue (nothing ever clears them)', () => {
    expect(ServiceDefinition.dirtyTracking).toBe(false)
    expect(ExitEntranceDefinition.dirtyTracking).toBe(false)
  })
})
