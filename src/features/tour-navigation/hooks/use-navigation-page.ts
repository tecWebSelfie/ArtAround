'use client'

/**
 * Derived state of the navigation page (cursor, route, guidance, commands,
 * strip status), so `TourNavigation` only lays it out. Composes
 * `use-tour-navigation` and `use-navigation-route`.
 */

import type { Museum } from '@/payload-types'
import { useEffect } from 'react'
import { useSearchParams } from 'next/navigation'
import { prewarmQrScanner } from '@/features/qr/lib/qr-scanner-module'
import { useIsGroupGuest } from '@/features/group-tours/components/GroupProvider'
import type { NavigationCatalogObject } from '@/features/tour-navigation/lib/tour-navigation'
import type { NavigationPageScope } from '../components/TourNavigation'
import type { NavigationTourSummary } from '../components/TourNavigationShell'
import { useNavigationRoute } from './use-navigation-route'
import { startsAtEnd, walkableNavMesh } from '@/features/tour-navigation/lib/museum-route'
import {
  destinationKey,
  directionsStatus,
  useDestinationName,
  useFlagLabel,
  useGuidance,
  useMuseumMapData,
  usePositionPrompt,
  useTourCommands,
  useTourCursor,
  useTourIds,
} from './use-tour-navigation'

/**
 * Everything the navigation page derives before drawing: the tour's cursor,
 * the route the map reports, guidance (GPS, compass, settings), the commands
 * every control runs, and the directions strip's status. The page component
 * only lays these out.
 */
export function useNavigationPage({
  scope,
  museum,
  catalog,
  tours,
}: {
  scope: NavigationPageScope
  museum: Museum
  catalog: NavigationCatalogObject[]
  tours: NavigationTourSummary[]
}) {
  const tour = scope.kind === 'tour' ? scope.tour : null
  const step = scope.kind === 'tour' ? scope.step : 0
  // URL state stays in the URL; this component reads it where map behavior needs it.
  const search = useSearchParams()
  // "Scan" is one tap away: load the scanner's code while the visitor looks at
  // the map, not after the tap (src/features/qr/lib/qr-scanner-module.ts).
  useEffect(prewarmQrScanner, [])
  const { museumMap, markers, rooms } = useMuseumMapData(museum.map)

  const { defaultDestination, destination, notes } = useTourCursor(tour, step, catalog)
  // The work the route leads to, if it is one (not a service or an exit).
  const nextObjectId = destination?.kind === 'object' ? destination.id : null
  // A work's id, or the node id of the entrance, service or exit where the
  // visitor said they stand.
  const currentObjectId = search.get('at')
  const {
    route,
    setRoute,
    routeUnavailable,
    setRouteUnavailable,
    onTourRoute,
    positioned,
    entrances,
    tourEntranceName,
    previewEntranceId,
  } = useNavigationRoute({
    tour,
    step,
    catalog,
    exitEntrances: markers.exitEntrances,
    objects: rooms.objects,
    destination,
    defaultDestination,
    currentObjectId,
  })
  // A stale/shared wheelchair URL still uses the standard mesh when this
  // museum has no wheelchair-specific mesh saved.
  const wheelchairRoute =
    Boolean(museum.navMeshWheelchair) && search.get('mobility') === 'wheelchair'
  const complete = tour !== null && step === tour.contents.length
  // Group guests follow the host, who leads them into the quiz too.
  const guest = useIsGroupGuest()

  const navMesh = walkableNavMesh(wheelchairRoute ? museum.navMeshWheelchair : museum.navMesh)
  const { settings, gps, compass, positionScope, guidance, here, hereLevelId } = useGuidance({
    museumId: museum.id,
    currentObjectId,
    rooms,
    route,
    navMesh,
  })
  // The plan needs a map to draw: without one the view stays 3D.
  const planView = settings.mapView === '2d' && Boolean(museumMap.parsed)
  const routedMarkerId = route?.endMarkerId
  const destinationName = useDestinationName(destination, catalog, markers, { routedMarkerId })

  const destinationLabel = useFlagLabel({
    destination,
    catalog,
    markers,
    routedMarkerId,
    // The flag marks the tour's next stop: it carries the stop's number.
    stop: onTourRoute && !complete ? step + 1 : null,
  })
  const { tourContentIds, tourObjectIds } = useTourIds(tour?.contents, catalog)
  const { commands, run, runId, nearbyCommands, setNavigation } = useTourCommands({
    museum,
    scope,
    tours,
    catalog,
    markers,
    reachedMarkerId: routedMarkerId,
    nearby: {
      enabled: settings.suggestions,
      notify: settings.gpsMode === 'off',
      rooms,
      point: here,
      levelId: hereLevelId,
      tourContentIds,
    },
  })

  const positionPrompt = usePositionPrompt({
    museumId: museum.id,
    entrances,
    guest,
    onEntrance: (id) => setNavigation('at', id),
    onScan: () => runId('scan'),
  })
  const status = directionsStatus({
    complete,
    positioned,
    // Only while there is no way back to give: once the visitor walks
    // away, directions lead them back to it.
    // A route that ends where it starts (the nearest exit asked for at an
    // entrance) is "here" too.
    atDestination:
      positioned &&
      guidance.steps.length === 0 &&
      (currentObjectId === nextObjectId || startsAtEnd(route)),
    routeUnavailable,
    stepFree: wheelchairRoute,
    hasDestination: Boolean(destination),
    hasSteps: guidance.steps.length > 0,
  })

  return {
    tour,
    step,
    museumMap,
    markers,
    rooms,
    defaultDestination,
    destination,
    notes,
    nextObjectId,
    currentObjectId,
    route,
    // What the map reports about the route, and the entrance it previews from.
    mapRouteProps: {
      onRouteUnavailable: setRouteUnavailable,
      onRouteChange: setRoute,
      previewEntranceId,
    },
    tourEntranceName,
    positioned,
    guest,
    navMesh,
    settings,
    sensors: { settings, gps, compass, walk: guidance.walk },
    proximityScopeKey: `${positionScope}:${destinationKey(destination)}`,
    guidance,
    planView,
    destinationLabel,
    tourObjectIds,
    commands,
    nearbyCommands,
    run,
    runId,
    setNavigation,
    positionPrompt,
    status,
    destinationName,
    complete,
    entrances,
  }
}
