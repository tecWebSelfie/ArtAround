'use client'

/**
 * Places the museum's markers (services, entrances, exits) where the map is
 * clicked. Used by both of their placement tools: `MarkerPlacementTool` in
 * the 3D scene and `MarkerPlanTool` on the 2D plan, whose clicks reach the
 * same `grid:click` event.
 */
import { emitter, type AnyNode, type AnyNodeId, type GridEvent, useScene } from '@pascal-app/core'
import { useEditor } from '@pascal-app/editor'
import { useViewer } from '@pascal-app/viewer'
import { useEffect } from 'react'
import { EXIT_ENTRANCE_NODE_TYPE, ExitEntranceNode } from './exit-entrance-node'
import { isExitEntranceDirection, isServiceType } from './markers'
import { groundLevelId } from './marker-hierarchy'
import { SERVICE_NODE_TYPE, ServiceNode } from './service-node'

/**
 * `setToolDefaults` seeds a new marker with its service type or direction, or
 * identifies a legacy unplaced service that needs its first map position.
 */
export type MarkerToolDefaults = { nodeId?: string; service?: string; direction?: string }

/** Listens for the click that places the armed marker. */
export function useMarkerPlacement(selectNode: (id: AnyNodeId) => void) {
  useEffect(() => {
    const onGridClick = (event: GridEvent) => placeMarker(event, selectNode)
    emitter.on('grid:click', onGridClick)
    return () => emitter.off('grid:click', onGridClick)
  }, [selectNode])
}

/**
 * Creates (or first places) the armed marker and goes back to selecting. In
 * the split view both tools hear the same click: the second finds no marker
 * armed any more, so the marker is placed once.
 */
function placeMarker(event: GridEvent, selectNode: (id: AnyNodeId) => void) {
  const scene = useScene.getState()
  const editor = useEditor.getState()
  // Markers live under a level (marker-hierarchy.ts): with none selected,
  // the ground level, never the scene root that `setScene` drops on load.
  // `localPosition` is the building frame, which a level shares in x/z
  // (Pascal's own spawn tool places the same way).
  const levelId = useViewer.getState().selection.levelId ?? groundLevelId(scene.nodes)
  const armed = editor.tool
  const current =
    (armed ? (editor.toolDefaults[armed] as MarkerToolDefaults | undefined) : undefined) ?? {}

  // The shared React tool can only mutate nodes while one of its two kinds
  // is armed; stale defaults from another editor tool must be ignored.
  if (armed !== SERVICE_NODE_TYPE && armed !== EXIT_ENTRANCE_NODE_TYPE) return

  // Legacy services can exist without a usable position, so give them a
  // first position here; all later movement uses Pascal's generic mover.
  if (current.nodeId) {
    scene.updateNode(
      current.nodeId as AnyNodeId,
      {
        // Level-local position: move the node under that level too.
        ...(levelId && { parentId: levelId }),
        position: event.localPosition,
        placed: true,
      } as Partial<AnyNode>,
    )
    selectNode(current.nodeId as AnyNodeId)
    useEditor.getState().armToolMode({ mode: 'select' })
    return
  }

  const node =
    armed === SERVICE_NODE_TYPE
      ? ServiceNode.parse({
          position: event.localPosition,
          service: isServiceType(current.service) ? current.service : 'infoPoint',
          placed: true,
        })
      : ExitEntranceNode.parse({
          position: event.localPosition,
          direction: isExitEntranceDirection(current.direction) ? current.direction : 'entrance',
          placed: true,
        })
  scene.createNode(node as unknown as AnyNode, (levelId ?? undefined) as AnyNodeId | undefined)
  selectNode(node.id as AnyNodeId)
  useEditor.getState().armToolMode({ mode: 'select' })
}
