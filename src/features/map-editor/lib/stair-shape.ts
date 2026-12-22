/**
 * The shape of a staircase as the museum's inspector shows it (`StairPanel`):
 * one choice out of five, where Pascal has a type plus a chain of flights and
 * landings. Reads the shape from the chain and writes it back with Pascal's
 * own planner, always as one undo step.
 */
import {
  type AnyNode,
  type AnyNodeId,
  DEFAULT_SPIRAL_STAIR_SWEEP_ANGLE,
  planStairPreset,
  runAsSingleSceneHistoryStep,
  type StairNode,
  type StairSegmentNode,
  useScene,
} from '@pascal-app/core'

export type StairTurn = 'left' | 'right'
/** `l` and `u` turn on landings; only the first three are in the visitors' routes. */
export type StairShape = 'straight' | 'l' | 'u' | 'curved' | 'spiral'

type Nodes = Record<string, AnyNode>

/** Pascal's sweep for a new curved stair. */
const CURVED_SWEEP = Math.PI / 2

export function stairSegments(stair: StairNode, nodes: Nodes) {
  return stair.children
    .map((id) => nodes[id])
    .filter((node): node is StairSegmentNode => node?.type === 'stair-segment')
}

/** Null for a chain that is none of the shapes (winding steps, more flights): Pascal's panel edits it. */
export function readStairShape(
  stair: StairNode,
  nodes: Nodes,
): { shape: StairShape; turn: StairTurn } | null {
  if (stair.stairType !== 'straight') return { shape: stair.stairType, turn: 'left' }
  const segments = stairSegments(stair, nodes)
  if (segments.some((segment) => segment.winder)) return null
  // The first segment attaches to nothing, whatever side it stores.
  const chain = segments
    .map(({ segmentType, attachmentSide }, index) =>
      index ? `${segmentType}:${attachmentSide}` : segmentType,
    )
    .join(' ')
  if (chain === 'stair') return { shape: 'straight', turn: 'left' }
  for (const turn of ['left', 'right'] as const) {
    if (chain === `stair landing:front stair:${turn}`) return { shape: 'l', turn }
    if (chain === `stair landing:front landing:${turn} stair:${turn}`) return { shape: 'u', turn }
  }
  return null
}

/** The width drawn: a straight stair's flights have their own. */
export const stairWidth = (stair: StairNode, nodes: Nodes) =>
  (stair.stairType === 'straight' ? stairSegments(stair, nodes)[0]?.width : undefined) ??
  stair.width

/** False when Pascal can't fit the shape between the stair's floors: nothing changes then. */
export function changeStairShape(id: AnyNodeId, shape: StairShape): boolean {
  const scene = useScene.getState()
  const stair = scene.nodes[id]
  if (stair?.type !== 'stair') return false

  if (shape === 'curved' || shape === 'spiral') {
    // The flights stay stored, unused, as in Pascal's panel.
    scene.updateNode(id, {
      stairType: shape,
      width: stairWidth(stair, scene.nodes),
      sweepAngle: shape === 'spiral' ? DEFAULT_SPIRAL_STAIR_SWEEP_ANGLE : CURVED_SWEEP,
      // Pascal draws a spiral stair from the floor up.
      ...(shape === 'spiral' ? { position: [stair.position[0], 0, stair.position[2]] } : {}),
    })
    return true
  }

  // The flights a curved stair kept from before, when they already have the shape.
  const kept = readStairShape({ ...stair, stairType: 'straight' }, scene.nodes)
  if (kept?.shape === shape) {
    scene.updateNode(id, { stairType: 'straight' })
    return true
  }

  try {
    const plan = planStairPreset(stair, scene.nodes, {
      layout: shape,
      turn: kept?.turn,
      width: stairWidth(stair, scene.nodes),
    })
    runAsSingleSceneHistoryStep(useScene, () => {
      scene.deleteNodes(plan.removeIds as AnyNodeId[])
      for (const segment of plan.segments) {
        if (scene.nodes[segment.id]) scene.updateNode(segment.id, segment)
        else scene.createNode(segment, id)
      }
      scene.updateNode(id, plan.stair)
    })
    return true
  } catch (error) {
    if (error instanceof RangeError) return false
    throw error
  }
}

/** Mirrors an L or U stair: its steps stay as they are. */
export function turnStair(stair: StairNode, turn: StairTurn) {
  const scene = useScene.getState()
  scene.updateNodes(
    stairSegments(stair, scene.nodes)
      .slice(1)
      .filter((segment) => segment.attachmentSide !== 'front')
      .map((segment) => ({ id: segment.id, data: { attachmentSide: turn } })),
  )
}

/** Widens the whole staircase, its flights and landings included. */
export function resizeStairWidth(id: AnyNodeId, width: number) {
  const scene = useScene.getState()
  const stair = scene.nodes[id]
  if (stair?.type !== 'stair') return
  scene.updateNodes([
    { id, data: { width } },
    ...stairSegments(stair, scene.nodes).map((segment) => ({
      id: segment.id,
      data: {
        width,
        // A turning landing is as deep as the stair is wide, or the next
        // flight wouldn't fit on it; a deeper one stays so.
        ...(segment.segmentType === 'landing' &&
        (segment.length <= segment.width || segment.length < width)
          ? { length: width }
          : {}),
      },
    })),
  ])
}
