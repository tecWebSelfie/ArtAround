/**
 * Pascal `NodeDefinition` of the service marker (schema in service-node.ts).
 * Registered by the museum plugin in `./index.ts`; counterpart of
 * exit-entrance-definition.ts.
 */

import type { NodeDefinition } from '@pascal-app/core'
import { markerPlanSymbol } from './plan-symbols'
import { planTool } from './plan-tool'
import { SERVICE_META } from './markers'
import { SERVICE_NODE_TYPE, ServiceNode } from './service-node'
import { ServiceOpeningHoursField } from './components/ServiceOpeningHoursField'

/**
 * Service marker: an `analysis` node, so Pascal never feeds it into the
 * collider world / navmesh. It is movable and selectable, and it shares the
 * museum plugin's marker placement tool with entrances and exits.
 */
export const ServiceDefinition: NodeDefinition<typeof ServiceNode> = {
  kind: SERVICE_NODE_TYPE,
  schema: ServiceNode,
  schemaVersion: 1,
  category: 'analysis',
  // Nothing rebuilds a marker from Pascal's dirty queue (no `geometry`, a
  // parametric renderer): left tracked, its marks would never clear, and the
  // map editor's save waits for that queue to drain (`sceneMounted`).
  dirtyTracking: false,
  // A colored disc with the marker's icon, as on the 3D map (plan-symbols.ts).
  floorplan: (node) =>
    markerPlanSymbol(SERVICE_META[node.service], node.position[0], node.position[2]),
  renderer: {
    kind: 'parametric',
    module: () => import('./components/ServiceRenderer'),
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
    service: 'infoPoint',
    placed: false,
  }),
  mcp: {
    description:
      'A museum service marker (toilets, food, shop, info point) placed on the map for visitors.',
  },
  presentation: {
    label: 'Service',
    description: 'A museum service (toilets, food, shop, info point) visitors can be routed to.',
    icon: {
      kind: 'component',
      module: () => import('./components/ServiceIcon'),
    },
  },
  parametrics: {
    groups: [
      {
        label: 'Opening hours',
        fields: [
          {
            key: 'openingHours',
            kind: 'custom',
            component: ServiceOpeningHoursField,
          },
        ],
      },
    ],
  },
}
