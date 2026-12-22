/**
 * Live editing of one map element from a museum inspector panel (`DoorPanel`,
 * `WallPanel`, `WindowPanel`): what a slider shows while it is dragged goes to
 * Pascal's live overrides, and only the released value is written to the
 * scene, by Pascal's own `commitMultiNodeFields`. One gesture is then one undo
 * step and one autosave. This is how Pascal's panels for several selected
 * elements work; only their commit half is exported, so the preview is here.
 */
import { type AnyNode, type AnyNodeId, useLiveNodeOverrides, useScene } from '@pascal-app/core'
import { commitMultiNodeFields } from '@pascal-app/editor'
import { useEffect, useMemo } from 'react'

function createNodePreview<N extends AnyNode>(id: AnyNodeId) {
  let pending: Partial<N> = {}
  // Marking the element is enough: Pascal redraws a door's or window's wall
  // itself, right after the opening.
  const redraw = () => useScene.getState().markDirty(id)

  // Arrow functions: the panels take them off this object.
  return {
    /** Shows `patch` on the map without storing it. */
    preview: (patch: Partial<N>) => {
      pending = { ...pending, ...patch }
      useLiveNodeOverrides.getState().set(id, patch as Record<string, unknown>)
      redraw()
    },
    /** Stores what was previewed, plus `patch`. Does nothing when nothing changed. */
    commit: (patch?: Partial<N>) => {
      const updates = { ...pending, ...patch } as Partial<AnyNode>
      pending = {}
      // Also clears the previewed fields from the live overrides.
      if (Object.keys(updates).length) commitMultiNodeFields([id], () => updates)
    },
    /** Drops the preview: the map goes back to the stored element. */
    cancel: () => {
      const keys = Object.keys(pending)
      if (!keys.length) return
      pending = {}
      useLiveNodeOverrides.getState().clearFields(id, keys)
      redraw()
    },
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
