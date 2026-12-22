'use client'

/**
 * Floating controls over the map: 3D/2D switch, map tools, service shortcuts,
 * GPS notices and the simulator stick. Rendered by `TourNavigation`
 * (feature: Tour navigation).
 */

import type { Museum } from '@/payload-types'
import { Paper, SegmentedControl, Tooltip, useMatches } from '@mantine/core'
import { ACCESSIBILITY_COLOR } from '@/theme'
import { SERVICE_META } from '@/features/map-editor/museum-plugin/markers'
import type {
  ExitEntranceMarker,
  ServiceMarker,
} from '@/features/map-editor/museum-plugin/markers-in-map'
import { SERVICE_TYPES, type ServiceType } from '@/features/map-editor/museum-plugin/service-node'
import { Accessibility, DoorOpen, LocateFixed, Maximize2 } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'next/navigation'
import { useTranslation } from 'react-i18next'
import { MapToolButton } from './DockButton'
import { NavigationSpotlight } from './NavigationSpotlight'
import {
  NavigationServices,
  NavigationServicesMenu,
  type NavigationServiceAction,
} from './NavigationServices'
import type { NavigationCommand } from '../lib/navigation-commands'
import { GuidanceSettings, type GuidanceSettingsValue } from './GuidanceSettings'
import { GpsSimulator } from './GpsSimulator'
import { mapAzimuth } from '@/features/map/lib/map-azimuth'
import { screenToPlan } from '@/features/tour-navigation/lib/journey-view'
import type { useGpsFix } from '../lib/gps-source'
import type { useCompass } from '../lib/compass-source'
import desktopClasses from './navigation-desktop.module.css'

/** How the camera frames the journey: the visitor's start, or the whole route. */
export type MapFraming = 'start' | 'route'

/**
 * The map's floating controls, ranked by role (the walk itself lives in the
 * dock below, `NavigationDock`):
 *
 *   [3D|2D]                        (top left: the map's own tools)     [▲ 0 ▼]
 *                                         (top right: the floor shown, on a museum with floors)
 *   [⤢ route view]   (only with a route to frame)
 *   [⚙ settings]
 *   notices (a column that scrolls only when it overflows)
 *   [simulated GPS stick]
 *            ┌ voice strip (while the assistant hears or answers) ┐
 *   ⬤ toilets
 *   ⬤ food       (bottom left: the services column, discs in their
 *   ⬤ exit        map-marker colours, so it doubles as the legend)
 *   ─
 *   ⬤ wheelchair
 *
 * The map's tools gather top left, under the logo, out of the way of a
 * work docked on the right and of the dock; the route view only once the
 * visitor has a position (before that there is no journey to frame).
 */
export function NavigationControls({
  museum,
  commands,
  nearby,
  onRun,
  services,
  exits,
  sensors,
  proximity,
  planAvailable,
  positioned = true,
  framing,
  onFramingChange,
  bottomRowRef,
  servicesColumnRef,
  topRowRef,
  voiceSlot,
  floorSwitch,
}: {
  museum: Museum
  commands: NavigationCommand[]
  nearby: NavigationCommand[]
  onRun: (command: NavigationCommand) => void
  services: ServiceMarker[]
  exits: ExitEntranceMarker[]
  /** The guidance settings and the GPS source they chose (for the simulator). */
  sensors: {
    settings: GuidanceSettingsValue
    gps: ReturnType<typeof useGpsFix>
    compass: ReturnType<typeof useCompass>
    /** The simulator's walk slid along walls (see `useRouteGuidance`). */
    walk: (east: number, north: number) => { east: number; north: number }
  }
  proximity: React.ReactNode
  /** Whether the museum has a map to draw as a plan (else no 3D/2D choice). */
  planAvailable: boolean
  /** Whether the visitor said where they are: until then the strip holds the one filled action. */
  positioned?: boolean
  /** The camera's framing and its switch; without a journey to frame, no switch. */
  framing?: MapFraming
  onFramingChange?: (framing: MapFraming) => void
  /** The bottom row of controls, which the map keeps the journey clear of. */
  bottomRowRef?: React.Ref<HTMLDivElement>
  /** The services column in that row, which covers only the map's left side. */
  servicesColumnRef?: React.Ref<HTMLDivElement>
  /** The top row (map view), which the map keeps the journey clear of too. */
  topRowRef?: React.Ref<HTMLDivElement>
  /** Where the assistant shows what it heard and answers, above the bottom row. */
  voiceSlot?: React.Ref<HTMLDivElement>
  /** The floor switch (`FloorSwitch`), top right on a museum with floors. */
  floorSwitch?: React.ReactNode
}) {
  const { t } = useTranslation('tour-navigation')
  const command = (id: string) => commands.find((item) => item.id === id)
  const runId = (id: string) => {
    const found = command(id)
    if (found) onRun(found)
  }
  const desktop = useMatches({ base: false, md: true })
  const { scrollRef, contentRef, overflowing } = useOverflowing()
  const serviceActions = useServiceActions({ museum, services, exits, runId })

  return (
    // The overlay is a size container: on a map squeezed to a strip (a phone
    // held sideways with "Where are you?" open, or very large text) there is
    // no room for a top row above the bottom bar, so below 8rem of map
    // height (rem: it scales with the text size) the top row empties (it
    // stays as an empty grid track, so the rows keep their places) and the
    // grid's gaps go; below 28rem the services column folds into a menu.
    // They never overlap the header or the bottom bar. Otherwise the notice
    // column between the two rows scrolls and shrinks, and the bottom bar is
    // never pushed below the footer by a simulator, a notice, or larger text
    // (The Navigation Reach Rule).
    <div className="relative h-full min-h-0 [container-type:size]">
      {/* The floor switch floats top right, apart from the map's tools on
        the left: it says which floor the map shows, like a lift's display. */}
      {floorSwitch && (
        <div className="pointer-events-none absolute top-(--nav-gap) right-(--nav-gap) z-10">
          {floorSwitch}
        </div>
      )}
      <div className="grid h-full min-h-0 grid-rows-[auto_minmax(0,1fr)_auto_auto_auto] gap-2 p-(--nav-gap) [@container(max-height:8rem)]:gap-0">
        {/* Top: the map as a model or as a plan (a per-device choice, like the
          guidance settings). The row itself takes no pointer events: empty
          map space beside it stays draggable. */}
        <div
          ref={topRowRef}
          // `topRow`: on a wide desktop it rises beside the centred tour card.
          // A row, not a column, on a phone held sideways (no height to stack in).
          className={`pointer-events-none flex min-w-0 flex-col items-start gap-2 phone-landscape:flex-row phone-landscape:items-center [@container(max-height:8rem)]:flex-row [@container(max-height:8rem)]:items-center ${desktopClasses.topRow}`}
        >
          {planAvailable && (
            <SegmentedControl
              aria-label={t('Map view')}
              value={sensors.settings.mapView}
              onChange={sensors.settings.setMapView}
              data={[
                { value: '3d', label: t('3D') },
                { value: '2d', label: t('2D') },
              ]}
              radius="xl"
              size="xs"
              className="pointer-events-auto shrink-0 shadow-(--mantine-shadow-md)"
            />
          )}
          {framing && onFramingChange && positioned && (
            <FramingTool framing={framing} onChange={onFramingChange} tooltip={desktop} />
          )}
          <GuidanceSettings
            settings={sensors.settings}
            gpsError={sensors.gps.error}
            compass={sensors.compass}
          />
        </div>
        <div
          ref={scrollRef}
          className={`min-h-0 w-full max-w-sm overflow-y-auto ${overflowing ? 'pointer-events-auto' : 'pointer-events-none'}`}
        >
          <div
            ref={contentRef}
            className="pointer-events-auto flex w-fit max-w-full flex-col gap-2"
          >
            {proximity}
          </div>
        </div>
        {/* The simulated GPS stick: its own row on the start edge, just above
          the controls (where a game pad's stick sits), so the map above it
          stays clear. Only in builds with the simulator, when chosen. */}
        {sensors.settings.gpsMode === 'simulated' ? (
          <div className="justify-self-start">
            <GpsSimulator
              onMove={(right, up) => {
                // The stick points on screen; the walk follows the map shown as turned.
                const { east, north } = screenToPlan(right, up, mapAzimuth())
                const walked = sensors.walk(east, north)
                sensors.gps.move(walked.east, walked.north)
                sensors.compass.turn(east, north)
              }}
            />
          </div>
        ) : (
          <div />
        )}
        {/* The assistant's voice strip, centred above the row (portalled by
          NavigationAssistant while it hears, thinks or answers). */}
        <div ref={voiceSlot} className="pointer-events-none flex justify-center empty:hidden" />
        {/* `bottomRowRef`: the map frames the visitor's journey above this
          row's bottom edge (FrameJourney in MuseumMap), so the route never
          hides under the dock bar.
          The row takes no pointer events. */}
        <div ref={bottomRowRef} className="flex items-end gap-2">
          {/* `servicesColumnRef`: the column (or its stand-in) covers only the
            map's left side, so the map frames beside it, not above it. */}
          <div ref={servicesColumnRef} className="flex items-end">
            {/* Services wait for a start: the landing asks one thing only. */}
            <div className={positioned ? '[@container(max-height:28rem)]:hidden' : 'hidden'}>
              <NavigationServices actions={serviceActions} />
            </div>
            {/* The column's stand-in on a short map. */}
            <div
              className={`pointer-events-auto hidden ${positioned ? '[@container(max-height:28rem)]:block' : ''}`}
            >
              <Paper radius="xl" shadow="md" p={3} withBorder>
                <NavigationServicesMenu actions={serviceActions} />
              </Paper>
            </div>
          </div>
          <NavigationSpotlight commands={commands} nearby={nearby} onRun={onRun} />
        </div>
      </div>
    </div>
  )
}

/**
 * The camera's two framings, one tap apart (navigation apps' "overview" and
 * "re-centre"): the visitor's start, close enough to find the avatar and the
 * room around it, which is how navigation opens; or the whole route, start
 * to destination. The button offers the other one, and tapping it again
 * after panning the map frames the same view afresh.
 */
function FramingTool({
  framing,
  onChange,
  tooltip,
}: {
  framing: MapFraming
  onChange: (framing: MapFraming) => void
  tooltip: boolean
}) {
  const { t } = useTranslation('tour-navigation')
  const label = framing === 'start' ? t('See the whole route') : t('Back to my position')
  const Icon = framing === 'start' ? Maximize2 : LocateFixed
  return (
    <Tooltip
      label={label}
      position="left"
      disabled={!tooltip}
      events={{ hover: true, focus: true, touch: false }}
    >
      <MapToolButton
        label={label}
        icon={<Icon size={20} aria-hidden />}
        onClick={() => onChange(framing === 'start' ? 'route' : 'start')}
      />
    </Tooltip>
  )
}

/**
 * Whether the notice column overflows. Only a genuinely overflowing column
 * owns pan gestures: empty map space stays draggable, and gaps between
 * overflowing notices remain scrollable.
 */
function useOverflowing() {
  const scrollRef = useRef<HTMLDivElement>(null)
  const contentRef = useRef<HTMLDivElement>(null)
  const [overflowing, setOverflowing] = useState(false)
  useEffect(() => {
    const scroll = scrollRef.current
    const content = contentRef.current
    if (!scroll || !content) return
    const update = () => setOverflowing(scroll.scrollHeight > scroll.clientHeight + 1)
    const observer = new ResizeObserver(update)
    observer.observe(scroll)
    observer.observe(content)
    // Notices mounting or unmounting change what overflows. Attribute and
    // text changes are left out: they fire on every hover and sensor update,
    // and a size change they cause already reaches the ResizeObserver.
    const mutations = new MutationObserver(update)
    mutations.observe(content, { childList: true, subtree: true })
    update()
    return () => {
      observer.disconnect()
      mutations.disconnect()
    }
  }, [])
  return { scrollRef, contentRef, overflowing }
}

/**
 * The services rail's route shortcuts: one per service type present (to the closest
 * instance), the nearest exit, the wheelchair route. Tapping an active one
 * returns to the tour route. Only placed markers can be routed to: an
 * unplaced service exists in the museum but has no position on the map yet.
 */
function useServiceActions({
  museum,
  services,
  exits,
  runId,
}: {
  museum: Museum
  services: ServiceMarker[]
  exits: ExitEntranceMarker[]
  runId: (id: string) => void
}) {
  const search = useSearchParams()
  const { t } = useTranslation('tour-navigation')
  // Literal `t()` calls (not a dynamic key) so `i18next-cli extract` sees the
  // service labels; the type-keyed lookup is only used for rendering.
  const serviceLabel: Record<ServiceType, string> = {
    bathrooms: t('Toilets'),
    food: t('Food'),
    infoPoint: t('Info point'),
    shop: t('Shop'),
  }
  const placedServices = services.filter((node) => node.placed)
  const hasExits = exits.some((node) => node.placed && node.direction === 'exit')
  const activeService = search.get('service')
  const exitTarget = search.get('exit')
  const actions: NavigationServiceAction[] = SERVICE_TYPES.filter((type) =>
    placedServices.some((node) => node.service === type),
  ).map((type) => ({
    id: type,
    label: serviceLabel[type],
    Icon: SERVICE_META[type].Icon,
    color: SERVICE_META[type].color,
    active: activeService === type,
    onSelect: () => runId(activeService === type ? 'resume-tour' : `service-type:${type}`),
  }))
  if (hasExits) {
    actions.push({
      id: 'exit',
      label: t('Nearest exit'),
      Icon: DoorOpen,
      color: 'red',
      active: Boolean(exitTarget),
      onSelect: () => runId(exitTarget ? 'resume-tour' : 'exit:nearest'),
    })
  }
  if (museum.navMeshWheelchair) {
    const stepFree = search.get('mobility') === 'wheelchair'
    actions.push({
      id: 'wheelchair',
      label: t('Wheelchair route'),
      Icon: Accessibility,
      color: ACCESSIBILITY_COLOR,
      active: stepFree,
      onSelect: () => runId(stepFree ? 'standard-route' : 'wheelchair'),
      toggle: true,
    })
  }
  return actions
}
