/**
 * Pascal `NodeDefinition` of the entrance/exit marker (schema in
 * exit-entrance-node.ts). Registered by the museum plugin in `./index.ts`.
 * Counterpart of service-definition.ts: keep the two in step.
 */

import type { NodeDefinition } from '@pascal-app/core'
import { markerPlanSymbol } from './plan-symbols'
import { planTool } from './plan-tool'
import { EXIT_ENTRANCE_META } from './markers'
import { EXIT_ENTRANCE_NODE_TYPE, ExitEntranceNode } from './exit-entrance-node'

/**
 * Entrance / exit marker. Like services it is an `analysis` node: a pure
 * position marker that never collides with visitors or the navmesh.
 */
export const ExitEntranceDefinition: NodeDefinition<typeof ExitEntranceNode> = {
  kind: EXIT_ENTRANCE_NODE_TYPE,
  schema: ExitEntranceNode,
  schemaVersion: 1,
  category: 'analysis',
  // Nothing rebuilds a marker from Pascal's dirty queue (no `geometry`, a
  // parametric renderer): left tracked, its marks would never clear, and the
  // map editor's save waits for that queue to drain (`sceneMounted`).
  dirtyTracking: false,
  // A colored disc with the marker's icon, as on the 3D map (plan-symbols.ts).
  floorplan: (node) =>
    markerPlanSymbol(EXIT_ENTRANCE_META[node.direction], node.position[0], node.position[2]),
  renderer: {
    kind: 'parametric',
    module: () => import('./components/ExitEntranceRenderer'),
  },
  capabilities: {
    movable: {
      axes: ['x', 'y', 'z'],
      directDrag: true,
    },
    selectable: {
      hitVolume: 'bbox',
    },
    deletable: true,
    duplicable: false,
  },
  tool: () => import('./components/MarkerPlacementTool'),
  extensions: planTool,
  defaults: () => ({
    object: 'node',
    parentId: null,
    visible: true,
    metadata: {},
    position: [0, 0, 0],
    direction: 'entrance',
    placed: false,
  }),
  mcp: {
    description:
      'A museum entrance or exit marker used as a tour start point or route destination.',
  },
  presentation: {
    label: 'Entrance / exit',
    description: 'An entrance or exit visitors can start from or be routed to.',
    icon: {
      kind: 'component',
      module: () => import('./components/ExitEntranceIcon'),
    },
  },
  parametrics: {
    groups: [
      {
        label: 'Direction',
        fields: [
          {
            key: 'direction',
            label: 'Entrance or exit',
            kind: 'enum',
            options: ['entrance', 'exit'],
            display: 'segmented',
          },
        ],
      },
    ],
  },
}
