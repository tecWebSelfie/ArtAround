'use client'

import type { FloorplanToolContext } from '@pascal-app/editor'
import { useMarkerPlacement } from '../use-marker-placement'

/**
 * Places a marker from the 2D plan (`planTool` in `../plan-tool.ts`). With
 * only the plan on screen Pascal doesn't render the 3D scene, where
 * `MarkerPlacementTool` lives, and clicks placed nothing. The plan draws its
 * own cursor, so there is nothing to show here.
 */
export default function MarkerPlanTool({ selectNode }: FloorplanToolContext) {
  useMarkerPlacement(selectNode)
  return null
}
