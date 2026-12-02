import {
  isOperationDoorType,
  useInteractive,
  type AnyNode,
  type AnyNodeId,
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
 * folding, pocket, barn, garage) in `operationState` (0 to 1).
 */

/**
 * Pascal's own thresholds: its editor toggles a swing door closed from half
 * its 90° swing (`toggleDoorOpenState`), and its navigation geometry drops an
 * operation door's leaf from 85% open (`OPERATION_DOOR_COLLIDER_OPEN_THRESHOLD`).
 */
const SWING_OPEN_FROM = Math.PI / 4
const OPERATION_OPEN_FROM = 0.85

export function isDoorNode(node: AnyNode | undefined): node is DoorNode {
  return node?.type === 'door'
}

/** Whether visitors can walk through `door` as stored: a leafless opening, or an open door. */
export function isDoorOpen(door: DoorNode) {
  if (door.openingKind === 'opening') return true
  return isOperationDoorType(door.doorType)
    ? (door.operationState ?? 0) >= OPERATION_OPEN_FROM
    : (door.swingAngle ?? 0) >= SWING_OPEN_FROM
}

/**
 * A door as the editor shows it. Pascal 1.0.4's editor opens and closes a
 * swing door only through its transient Open/Close action (the door panel
 * has an "Open" slider for operation doors alone), which it never writes to
 * the node, while its navigation geometry poses the leaf by that transient
 * state. The map save folds it into the stored door (`withEditorDoorStates`),
 * so Open/Close is a stored decision and the navmesh saved with it agrees.
 */
export function editorDoor(door: DoorNode): DoorNode {
  const state = useInteractive.getState().doors[door.id as AnyNodeId]
  return state ? { ...door, ...state } : door
}

/** `scene` with every door as the editor shows it (see `editorDoor`). */
export function withEditorDoorStates<T extends { nodes: Record<string, unknown> }>(scene: T): T {
  const nodes = Object.fromEntries(
    Object.entries(scene.nodes).map(([id, node]) => [
      id,
      isDoorNode(node as AnyNode) ? editorDoor(node as DoorNode) : node,
    ]),
  )
  return { ...scene, nodes }
}
