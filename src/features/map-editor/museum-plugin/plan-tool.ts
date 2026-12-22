/**
 * What the marker definitions add to Pascal's 2D plan: their placement tool.
 * The key is the editor's `FLOORPLAN_NODE_EXTENSION_KEY`, spelled out because
 * the visitors' map loads the definitions too, without the editor's code.
 */
import type { FloorplanNodeExtension } from '@pascal-app/editor'

export const planTool: Readonly<Record<string, unknown>> = {
  'pascal:editor/floorplan': {
    tool: () => import('./components/MarkerPlanTool'),
  } satisfies FloorplanNodeExtension,
}
