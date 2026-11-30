import {
  isOperationDoorType,
  useInteractive,
  type AnyNode,
  type AnyNodeId,
  type DoorInteractiveState,
  type DoorNode,
} from '@pascal-app/core'
import type { NavSceneRegistry } from '@pascal-app/editor'

/**
 * Museum doors on the visitor's map. A door (`openingKind: 'door'`) is a
 * passage visitors open themselves: the map has no notion of a locked door,
 * and the navmeshes route through every doorway, closed doors included
 * (`withoutDoorLeaves` here for maps saved in the editor, the wall gaps of
 * `scripts/seed-demo-museum.ts` for the demo museum). Pascal stores a door
 * shut by default (`swingAngle` 0) and its 3D renderer draws that, while its
 * 2D plan always draws the door symbol open at 90°: so a route crossed doors
 * the 3D map showed closed. The visitor's 3D map therefore shows every door
 * open, as the plan does, through Pascal's transient door state
 * (`useInteractive`), never by rewriting the stored map.
 */

/** The transient state Pascal's door renderer reads to draw `door` fully open. */
function openState(door: DoorNode): DoorInteractiveState {
  // Sliding, folding, pocket and garage doors open by `operationState`;
  // hinged, double and French doors by their leaves' swing.
  return isOperationDoorType(door.doorType) ? { operationState: 1 } : { swingAngle: Math.PI / 2 }
}

/**
 * Draws every door of `nodes` open on the 3D map; the returned function puts
 * them back as stored. Called before the scene mounts, so Pascal builds the
 * doors open from the first frame (its door system reads this state on
 * every build).
 */
export function openMuseumDoors(nodes: Record<string, AnyNode>) {
  const doors = Object.values(nodes).filter((node): node is DoorNode => node.type === 'door')
  const { setDoorOpenState, removeDoorOpenState } = useInteractive.getState()
  for (const door of doors) setDoorOpenState(door.id as AnyNodeId, openState(door))
  return () => {
    for (const door of doors) removeDoorOpenState(door.id as AnyNodeId)
  }
}

/**
 * Pascal's navigation geometry without its door leaves: Pascal adds a closed
 * leaf as a collider filling the doorway, which would wall rooms off from the
 * saved navmeshes. The walls keep their door cut-outs, so a route still has to
 * pass through the doorway.
 */
export function withoutDoorLeaves(registry: NavSceneRegistry): NavSceneRegistry {
  return Object.fromEntries(
    Object.entries(registry).filter(([, entry]) => entry?.node.type !== 'door'),
  ) as NavSceneRegistry
}
