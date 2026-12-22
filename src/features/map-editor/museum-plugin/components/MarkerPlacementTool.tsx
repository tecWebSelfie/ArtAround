'use client'

import { emitter, type GridEvent } from '@pascal-app/core'
import { CursorSphere, useEditor, useRegistryToolContext } from '@pascal-app/editor'
import { useEffect, useRef } from 'react'
import type { Group } from 'three'
import {
  EXIT_ENTRANCE_META,
  SERVICE_META,
  isExitEntranceDirection,
  isServiceType,
} from '../markers'
import { SERVICE_NODE_TYPE } from '../service-node'
import { type MarkerToolDefaults, useMarkerPlacement } from '../use-marker-placement'

/**
 * One placement tool for both marker kinds, because their definitions share
 * `tool`. Zero-prop, like every registry tool; it reads the armed kind from the
 * editor store and creates a marker on `grid:click` (`useMarkerPlacement`).
 * It lives in the 3D scene, which is off while only the plan shows: there
 * `MarkerPlanTool` does the same. Placed markers move
 * through Pascal's generic surface-aware mover; this tool handles only initial
 * placement, including legacy service nodes without coordinates.
 *
 * Markers are children of the active level, in level-local coordinates, as
 * Pascal's own `spawn` tool places its marker: `setScene` drops roots other
 * than the site (marker-hierarchy.ts). Museum buildings sit at the origin, so
 * level-local x/z are also the plan positions used by `floorplan`.
 */
export default function MarkerPlacementTool() {
  const tool = useEditor((state) => state.tool)
  const defaults = useEditor((state) =>
    tool ? (state.toolDefaults[tool] as MarkerToolDefaults | undefined) : undefined,
  )
  const cursorRef = useRef<Group>(null)
  const { selectNode } = useRegistryToolContext()
  useMarkerPlacement(selectNode)

  const isService = tool === SERVICE_NODE_TYPE
  const service = isServiceType(defaults?.service) ? defaults.service : 'infoPoint'
  const direction = isExitEntranceDirection(defaults?.direction) ? defaults.direction : 'entrance'
  const marker = isService ? SERVICE_META[service] : EXIT_ENTRANCE_META[direction]

  useEffect(() => {
    const onGridMove = (event: GridEvent) => {
      cursorRef.current?.position.set(event.position[0], event.position[1], event.position[2])
    }

    emitter.on('grid:move', onGridMove)
    return () => emitter.off('grid:move', onGridMove)
  }, [])

  if (!tool) return null

  return (
    <CursorSphere
      ref={cursorRef}
      color={marker.hex}
      tooltipContent={<marker.Icon size={20} color="#ffffff" />}
    />
  )
}
