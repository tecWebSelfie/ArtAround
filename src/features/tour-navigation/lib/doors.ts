/**
 * Door state of a museum map: a closed door is an obstacle for navmeshes and is
 * drawn shut in 3D and 2D. Used by `nav-geometry` and the map editor's
 * `MuseumFloorplan`.
 */
import {
  clampDoorOperationState,
  DOOR_SWING_OPEN_ANGLE,
  isOperationDoorType,
  type AnyNode,
  type DoorNode,
} from '@pascal-app/core'

/**
 * Museum doors. The stored door is the truth for the whole app: a director
 * closes a door in the map editor to say the way through is not open to
 * visitors, so a closed door is an obstacle for the saved navmeshes, is drawn
 * shut on the 3D map (Pascal's renderer reads the stored state) and gets a
 * closed mark on the 2D plan (`MuseumFloorplan`), whose Pascal door symbol is
 * always drawn open.
 *
 * Where Pascal stores "open": a swing door (hinged, double, French) in
 * `swingAngle` (0 closed, π/2 fully open), every other kind (sliding,
 * folding, pocket, barn, garage) in `operationState` (0 to 1). The director
 * sets both with the door panel's own "How far open" slider (swing doors in degrees,
 * 0 to 90°; operation doors as a percentage), which writes the node and so
 * is saved with the map. The action menu's Open/Close and the "swap side"
 * actions only preview (`useInteractive.doors`) and are never read here: the
 * navmesh (`nav-geometry.ts`) and the plan follow the stored door alone.
 */

/**
 * Pascal's own thresholds: its editor toggles a swing door closed from half
 * its full swing (`toggleDoorOpenState`), and its navigation geometry drops an
 * operation door's leaf from 85% open (`OPERATION_DOOR_COLLIDER_OPEN_THRESHOLD`,
 * not exported, hence the copy).
 */
const SWING_OPEN_FROM = DOOR_SWING_OPEN_ANGLE / 2
const OPERATION_OPEN_FROM = 0.85

export function isDoorNode(node: AnyNode | undefined): node is DoorNode {
  return node?.type === 'door'
}

/** Whether visitors can walk through `door` as stored: a leafless opening, or an open door. */
export function isDoorOpen(door: DoorNode) {
  if (door.openingKind === 'opening') return true
  return isOperationDoorType(door.doorType)
    ? clampDoorOperationState(door.operationState) >= OPERATION_OPEN_FROM
    : (door.swingAngle ?? 0) >= SWING_OPEN_FROM
}
