'use client'

/**
 * What the map reports about the route and what follows from it (heading to
 * the next stop, position confirmed, start entrance). Used by
 * `use-navigation-page`.
 */

import type { Tour } from '@/payload-types'
import { useState } from 'react'
import { useNamedEntrances } from '@/features/museums/hooks/use-named-entrances'
import type { MuseumRooms } from '@/features/museums/lib/museum-rooms'
import type { ExitEntranceMarker } from '@/features/map-editor/museum-plugin/markers-in-map'
import type {
  NavigationCatalogObject,
  NavigationDestination,
} from '@/features/tour-navigation/lib/tour-navigation'
import type { MuseumRoute } from '../components/MuseumMap'
import { useTourEntrance } from './use-tour-navigation'

/**
 * What the map reports about the route to the destination (the route itself,
 * whether it is unreachable) and what follows from it: whether the visitor is
 * heading to the tour's next stop, whether their position is confirmed, and
 * the entrance named and previewed at the tour's start.
 */
export function useNavigationRoute({
  tour,
  step,
  catalog,
  exitEntrances,
  objects,
  destination,
  defaultDestination,
  currentObjectId,
}: {
  tour: Tour | null
  step: number
  catalog: NavigationCatalogObject[]
  exitEntrances: ExitEntranceMarker[]
  objects: MuseumRooms['objects']
  destination: NavigationDestination | null
  defaultDestination: string | null
  /** The `at` URL value: a work's id, or an entrance's node id. */
  currentObjectId: string | null
}) {
  const [routeUnavailable, setRouteUnavailable] = useState(false)
  const [route, setRoute] = useState<MuseumRoute | null>(null)
  // In a tour, heading to its next stop (not somewhere the visitor chose).
  const onTourRoute =
    tour !== null && destination?.kind === 'object' && destination.id === defaultDestination
  // Positioned once the map resolved `at` to a work or an entrance on it (an
  // `at` naming nothing there, e.g. an entrance since removed, is no
  // position: the map shows a guess, so the strip asks again). Without a
  // resolved route yet (or a museum with no map) the URL is all there is.
  const positioned = route ? route.confirmed : Boolean(currentObjectId)
  const entrances = useNamedEntrances(exitEntrances)
  const { tourEntranceId, previewEntranceId } = useTourEntrance({
    tour,
    step,
    catalog,
    exitEntrances,
    objects,
    onTourRoute,
  })
  const tourEntranceName = entrances.find((entrance) => entrance.id === tourEntranceId)?.name
  return {
    route,
    setRoute,
    routeUnavailable,
    setRouteUnavailable,
    onTourRoute,
    positioned,
    entrances,
    tourEntranceName,
    previewEntranceId,
  }
}
