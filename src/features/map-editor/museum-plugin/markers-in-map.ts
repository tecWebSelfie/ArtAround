/**
 * Reads museum markers (services, entrances, exits) out of a saved map or live
 * scene. Shared by the museum page, the visit planner (`api/plan-tour`) and
 * tour navigation so they all agree on what is a marker. Pure, client-safe.
 */

import type { z } from 'zod'
import { levelOf } from '@/features/map/lib/levels'
import { ExitEntranceNode } from './exit-entrance-node'
import { ServiceNode } from './service-node'

/**
 * A service or an entrance/exit marker. On a map with stacked floors each
 * also carries the level it stands on, read from the nodes' parents (`levelOf`): plan
 * coordinates overlap between floors, so a choice by position alone cannot
 * tell an entrance upstairs from one downstairs.
 */
export type ServiceMarker = z.infer<typeof ServiceNode> & { levelId?: string | null }
export type ExitEntranceMarker = z.infer<typeof ExitEntranceNode> & { levelId?: string | null }

/**
 * Parse every museum marker out of any node record: a Payload `map` JSON blob,
 * an already-validated build, or the live editor scene. One helper so the
 * editor panel, the museum page badges and tour navigation agree on what a
 * service / entrance / exit is.
 */
export function collectMuseumMarkers(nodes: Record<string, unknown> | null | undefined): {
  services: ServiceMarker[]
  exitEntrances: ExitEntranceMarker[]
} {
  const services: ServiceMarker[] = []
  const exitEntrances: ExitEntranceMarker[] = []
  for (const node of Object.values(nodes ?? {})) {
    const service = ServiceNode.safeParse(node)
    if (service.success) {
      services.push({ ...service.data, levelId: levelOf(nodes ?? {}, service.data.id) })
      continue
    }
    const exitEntrance = ExitEntranceNode.safeParse(node)
    if (exitEntrance.success) {
      exitEntrances.push({
        ...exitEntrance.data,
        levelId: levelOf(nodes ?? {}, exitEntrance.data.id),
      })
    }
  }
  return { services, exitEntrances }
}

/**
 * The entrances visitors can start from: placed on the map (an unplaced
 * marker has no position to route from). One definition for the map's route
 * start, "Where are you?" and the visit planner.
 */
export function placedEntrances(markers: readonly ExitEntranceMarker[]) {
  return markers.filter((marker) => marker.placed && marker.direction === 'entrance')
}

/** A Payload `map` JSON field's placed entrances (`placedEntrances`), parsed. */
export function mapPlacedEntrances(map: unknown) {
  return placedEntrances(collectMuseumMarkers(mapNodes(map)).exitEntrances)
}

/** Read the `nodes` record out of a Payload `map` JSON field without trusting its shape. */
export function mapNodes(map: unknown): Record<string, unknown> | null {
  if (!map || typeof map !== 'object') return null
  const nodes = (map as { nodes?: unknown }).nodes
  return nodes && typeof nodes === 'object' ? (nodes as Record<string, unknown>) : null
}
