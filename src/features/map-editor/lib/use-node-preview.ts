/**
 * Live editing of one map element from a museum inspector panel (`DoorPanel`,
 * `WallPanel`, `WindowPanel`): what a slider shows while it is dragged goes to Pascal's live
 * overrides, and only the released value is written to the scene. One gesture
 * is then one undo step and one autosave. Pascal's own panels work the same
 * way, but `@pascal-app/nodes` doesn't export their helpers.
 */
import { type AnyNode, type AnyNodeId, useLiveNodeOverrides, useScene } from '@pascal-app/core'
import { useEffect, useMemo } from 'react'

function createNodePreview<N extends AnyNode>(id: AnyNodeId) {
  let pending: Partial<N> = {}

  // The host too: a door cuts its wall.
  const redraw = () => {
    const scene = useScene.getState()
    scene.markDirty(id)
    const parentId = scene.nodes[id]?.parentId
    if (parentId) scene.markDirty(parentId as AnyNodeId)
  }
  const clear = () => {
    const keys = Object.keys(pending)
    if (!keys.length) return
    pending = {}
    useLiveNodeOverrides.getState().clearFields(id, keys)
    redraw()
  }

  return {
    /** Shows `patch` on the map without storing it. */
    preview(patch: Partial<N>) {
      pending = { ...pending, ...patch }
      useLiveNodeOverrides.getState().set(id, patch as Record<string, unknown>)
      redraw()
    },
    /** Stores what was previewed, plus `patch`. Does nothing when nothing changed. */
    commit(patch?: Partial<N>) {
      const updates = { ...pending, ...patch }
      if (Object.keys(updates).length && useScene.getState().nodes[id]) {
        useScene.getState().updateNode(id, updates as Partial<AnyNode>)
        redraw()
      }
      clear()
    },
    /** Drops the preview: the map goes back to the stored element. */
    cancel: clear,
  }
}

/**
 * `node` as the map shows it now (the panel's own previews and the drag
 * handles' ones included), with the actions that preview and store changes.
 */
export function useNodePreview<N extends AnyNode>(node: N) {
  const live = useLiveNodeOverrides((state) => state.overrides.get(node.id))
  const actions = useMemo(() => createNodePreview<N>(node.id), [node.id])
  // A panel closed mid-gesture must not leave its preview on the map.
  useEffect(() => () => actions.cancel(), [actions])
  return { shown: live ? ({ ...node, ...live } as N) : node, ...actions }
}
