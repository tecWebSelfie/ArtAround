'use client'

/**
 * Floating controls over the map: 3D/2D switch, service shortcuts, GPS notices,
 * simulator stick and the bottom action bar. Rendered by `TourNavigation`
 * (feature: Tour navigation).
 */

import type { Museum } from '@/payload-types'
import {
  ActionIcon,
  Button,
  Group,
  Kbd,
  Paper,
  SegmentedControl,
  Tooltip,
  useMatches,
} from '@mantine/core'
import { spotlight } from '@mantine/spotlight'
import { ACCESSIBILITY_COLOR } from '@/theme'
import { SERVICE_META } from '@/features/map-editor/museum-plugin/markers'
import type {
  ExitEntranceMarker,
  ServiceMarker,
} from '@/features/map-editor/museum-plugin/markers-in-map'
import { SERVICE_TYPES, type ServiceType } from '@/features/map-editor/museum-plugin/service-node'
import {
  Accessibility,
  DoorOpen,
  LocateFixed,
  MapPinCheck,
  Maximize2,
  Navigation,
  Route,
  ScanQrCode,
  Search,
} from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'next/navigation'
import { useTranslation } from 'react-i18next'
import { DockButton, MapToolButton } from './DockButton'
import { NavigationSpotlight } from './NavigationSpotlight'
import {
  NavigationServices,
  NavigationServicesMenu,
  type NavigationServiceAction,
} from './NavigationServices'
import { NAVIGATION_COMPACT_ACTION_CLASS } from '../lib/navigation-touch'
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
 * The map's floating controls, ranked by role rather than drawn alike
 * (reports/Navigazione museale e assistente vocale.md):
 *
 *   [3D|2D]                                         (top row)
 *   notices (a column that scrolls only when it overflows)
 *   [simulated GPS stick]
 *            ┌ voice strip (while the assistant hears or answers) ┐
 *   [🚻]                                           [⤢ route view]
 *   [🍴]                                           [⚙ settings]
 *   [🚪]          [ Scan ]
 *   [♿]     [ contextual action ]                  ( 🎙 )
 *   [Search · Resume]
 *   services       the way forward, centred         tools, the voice
 *
 * - Bottom left, the services column (`NavigationServices`): colored icons,
 *   one tap each, the map's legend too; above the search capsule.
 * - Centre, what moves the visit on: Scan (the constant anchor, a dark
 *   shutter) over the contextual action: "I'm here" when a destination is
 *   chosen, else "Open next stop" in a tour, else "Where to?". It is the
 *   screen's one filled action only once the visitor has a position; before
 *   that the strip's "Start from …" is, and this one steps back to `light`.
 * - Bottom right, within the right thumb's reach: the map's own tools
 *   (the route view, guidance settings) as quiet white icons, and under them
 *   the assistant's microphone, a slot `NavigationFooter` portals into
 *   (`assistantSlot`): the button has room around it for its listening
 *   state instead of sitting squeezed in the directions strip. What the
 *   assistant hears and answers shows in `voiceSlot`, above the row.
 *
 * While "Where are you?" is opened in the strip below (`asking`), it holds
 * scan and search: the map leaves them out (and "Where to?", as a route
 * needs a start first), so each answer is offered once. A tour's next stop
 * stays: reading it needs no position.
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
  asking = false,
  positioned = true,
  framing,
  onFramingChange,
  bottomRowRef,
  topRowRef,
  assistantSlot,
  voiceSlot,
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
  /** "Where are you?" is opened in the strip, offering scan and search itself. */
  asking?: boolean
  /** Whether the visitor said where they are: until then the strip holds the one filled action. */
  positioned?: boolean
  /** The camera's framing and its switch; without a journey to frame, no switch. */
  framing?: MapFraming
  onFramingChange?: (framing: MapFraming) => void
  /** The bottom row of controls, which the map keeps the journey clear of. */
  bottomRowRef?: React.Ref<HTMLDivElement>
  /** The top row (map view), which the map keeps the journey clear of too. */
  topRowRef?: React.Ref<HTMLDivElement>
  /** Where the assistant's microphone button is portalled (bottom right). */
  assistantSlot?: React.Ref<HTMLDivElement>
  /** Where the assistant shows what it heard and answers, above the bottom row. */
  voiceSlot?: React.Ref<HTMLDivElement>
}) {
  const command = (id: string) => commands.find((item) => item.id === id)
  const runId = (id: string) => {
    const found = command(id)
    if (found) onRun(found)
  }
  // Toggling an active service/exit off returns to the tour route.
  const resume = command('resume-tour')
  const serviceActions = useServiceActions({ museum, services, exits, runId })

  // The centre's contextual action (see the header comment): arriving at
  // the destination, else the tour's next stop, else choosing where to go.
  const arrived = command('arrived')
  const lead = arrived ?? command('next-stop')
  // While "Where are you?" asks, it offers scan and search itself.
  const offerSearch = !asking
  const scan = !asking && command('scan')
  const desktop = useMatches({ base: false, md: true })
  // On a squeezed map (see the container below) the capsules lie flat, so
  // the bottom row is one tool high and stays above the footer.
  const capsuleLayout =
    'pointer-events-auto flex-col items-stretch gap-1 [@container(max-height:8rem)]:flex-row'
  const capsule = `flex ${capsuleLayout}`
  // The services column needs about six buttons of height: on a map shorter
  // than 28rem (rem: it scales with the text size) the same actions open
  // from the capsule's Services button instead (the container queries below,
  // written out whole so Tailwind finds them).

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
    <div className="h-full min-h-0 [container-type:size]">
      <div className="grid h-full min-h-0 grid-rows-[auto_minmax(0,1fr)_auto_auto_auto] gap-2 p-2 from-md:p-(--mantine-spacing-md) [@container(max-height:8rem)]:gap-0">
        <TopRow topRowRef={topRowRef} planAvailable={planAvailable} settings={sensors.settings} />
        <NoticeColumn>{proximity}</NoticeColumn>
        {sensors.settings.gpsMode === 'simulated' ? (
          <SimulatorRow gps={sensors.gps} compass={sensors.compass} walk={sensors.walk} />
        ) : (
          <div />
        )}
        {/* The assistant's voice strip, centred above the row (portalled by
          NavigationAssistant while it hears, thinks or answers). */}
        <div ref={voiceSlot} className="pointer-events-none flex justify-center empty:hidden" />
        {/* `bottomRowRef`: the map frames the visitor's journey above this row
          (FrameJourney in MuseumMap), so the route never hides under it.
          The grid takes no pointer events. */}
        <div ref={bottomRowRef} className="grid grid-cols-[1fr_auto_1fr] items-end gap-2">
          <StartEdge
            capsule={capsule}
            capsuleLayout={capsuleLayout}
            lead={lead}
            offerSearch={offerSearch}
            resume={resume}
            serviceActions={serviceActions}
            onRun={onRun}
          />
          <CentreActions
            scan={Boolean(scan)}
            lead={lead}
            arrived={Boolean(arrived)}
            positioned={positioned}
            offerSearch={offerSearch}
            onRun={onRun}
            runId={runId}
          />
          <EndEdge
            framing={framing}
            onFramingChange={onFramingChange}
            tooltip={desktop}
            sensors={sensors}
            assistantSlot={assistantSlot}
          />
          <NavigationSpotlight commands={commands} nearby={nearby} onRun={onRun} />
        </div>
      </div>
    </div>
  )
}

type Sensors = Parameters<typeof NavigationControls>[0]['sensors']

/**
 * Top: the map as a model or as a plan (a per-device choice, like the
 * guidance settings). The row itself takes no pointer events: empty map space
 * beside it stays draggable.
 */
function TopRow({
  topRowRef,
  planAvailable,
  settings,
}: {
  topRowRef?: React.Ref<HTMLDivElement>
  planAvailable: boolean
  settings: Sensors['settings']
}) {
  const { t } = useTranslation('tour-navigation')
  return (
    <div
      ref={topRowRef}
      className={`pointer-events-none flex min-w-0 items-center gap-2 [@container(max-height:8rem)]:*:hidden ${desktopClasses.topRow}`}
    >
      {planAvailable && (
        <SegmentedControl
          aria-label={t('Map view')}
          value={settings.mapView}
          onChange={settings.setMapView}
          data={[
            { value: '3d', label: t('3D') },
            { value: '2d', label: t('2D') },
          ]}
          radius="xl"
          size="xs"
          className="pointer-events-auto shrink-0 shadow-(--mantine-shadow-md)"
        />
      )}
    </div>
  )
}

/** The GPS notices column: it takes pointer events only while it overflows and scrolls. */
function NoticeColumn({ children }: { children: React.ReactNode }) {
  const { scrollRef, contentRef, overflowing } = useOverflowing()
  return (
    <div
      ref={scrollRef}
      className={`min-h-0 w-full max-w-sm overflow-y-auto ${overflowing ? 'pointer-events-auto' : 'pointer-events-none'}`}
    >
      <div ref={contentRef} className="pointer-events-auto flex w-fit max-w-full flex-col gap-2">
        {children}
      </div>
    </div>
  )
}

/**
 * The simulated GPS stick: its own row on the start edge, just above
 * the controls (where a game pad's stick sits), so the map above it
 * stays clear. Only in builds with the simulator, when chosen.
 */
function SimulatorRow({ gps, compass, walk }: Pick<Sensors, 'gps' | 'compass' | 'walk'>) {
  return (
    <div className="justify-self-start">
      <GpsSimulator
        onMove={(right, up) => {
          // The stick points on screen; the walk follows the map shown as turned.
          const { east, north } = screenToPlan(right, up, mapAzimuth())
          const walked = walk(east, north)
          gps.move(walked.east, walked.north)
          compass.turn(east, north)
        }}
      />
    </div>
  )
}

/**
 * The bottom row's centre: a shutter over its caption-sized action. Scan is
 * the constant anchor (a 52px circle, the assistant button's size, like a
 * camera's shutter), the contextual action a smaller pill beneath it. On a
 * short screen (a phone held sideways) the two sit side by side instead.
 */
function CentreActions({
  scan,
  lead,
  arrived,
  positioned,
  offerSearch,
  onRun,
  runId,
}: {
  scan: boolean
  lead: NavigationCommand | undefined
  arrived: boolean
  /** Whether the visitor said where they are: picks the one filled action. */
  positioned?: boolean
  offerSearch: boolean
  onRun: (command: NavigationCommand) => void
  runId: (id: string) => void
}) {
  const { t } = useTranslation('tour-navigation')
  const desktop = useMatches({ base: false, md: true })
  const pill = `${NAVIGATION_COMPACT_ACTION_CLASS} shadow-(--mantine-shadow-md)`
  return (
    <div className="pointer-events-auto col-start-2 row-start-1 flex flex-col items-center gap-2 [@media(max-height:30rem)]:flex-row">
      {/* Only when the visitor has the command. Group guests lack it,
        as the host leads (see guestCommands); a button that does
        nothing is worse than none. */}
      {scan && (
        <Tooltip
          label={t('Scan a QR code')}
          disabled={!desktop}
          events={{ hover: true, focus: true, touch: false }}
        >
          <ActionIcon
            onClick={() => runId('scan')}
            size={52}
            radius="xl"
            variant="filled"
            // The map stays light in both themes, so the shutter is always dark ink.
            color="dark"
            autoContrast
            aria-label={t('Scan a QR code')}
            className="shadow-(--mantine-shadow-md)"
          >
            <ScanQrCode size={24} aria-hidden />
          </ActionIcon>
        </Tooltip>
      )}
      {lead ? (
        <Button
          color="museum.8"
          // One filled action per screen: before the visitor says where
          // they are, that is the strip's "Start from …".
          variant={positioned ? 'filled' : 'white'}
          autoContrast
          radius="xl"
          size="sm"
          leftSection={
            arrived ? <MapPinCheck size={16} aria-hidden /> : <Navigation size={16} aria-hidden />
          }
          className={pill}
          onClick={() => onRun(lead)}
        >
          {lead.label}
        </Button>
      ) : (
        offerSearch && (
          <Button
            color="museum.8"
            variant={positioned ? 'filled' : 'white'}
            autoContrast
            radius="xl"
            size="sm"
            leftSection={<Search size={16} aria-hidden />}
            aria-keyshortcuts="/ Control+K Meta+K"
            className={pill}
            onClick={spotlight.open}
          >
            {t('Where to?')}
          </Button>
        )
      )}
    </div>
  )
}

/**
 * Start edge: the services column, then search and leaving the chosen
 * destination (and, on a short map, the services menu).
 */
function StartEdge({
  capsule,
  capsuleLayout,
  lead,
  offerSearch,
  resume,
  serviceActions,
  onRun,
}: {
  capsule: string
  capsuleLayout: string
  lead: NavigationCommand | undefined
  offerSearch: boolean
  resume: NavigationCommand | undefined
  serviceActions: NavigationServiceAction[]
  onRun: (command: NavigationCommand) => void
}) {
  const { t } = useTranslation('tour-navigation')
  const desktop = useMatches({ base: false, md: true })
  const showSearch = Boolean(lead) && offerSearch
  return (
    <div className="col-start-1 row-start-1 flex flex-col items-start gap-2 justify-self-start">
      <div className="[@container(max-height:28rem)]:hidden">
        <NavigationServices actions={serviceActions} />
      </div>
      {(showSearch || resume || serviceActions.length > 0) && (
        <Paper
          radius="xl"
          shadow="md"
          p={3}
          withBorder
          role="group"
          aria-label={t('Find a work')}
          // With only the services menu to hold, the capsule shows on a
          // short map alone.
          className={showSearch || resume ? capsule : `hidden ${capsuleLayout} [@container(max-height:28rem)]:flex`}
        >
          {/* The services column's stand-in on a short map only (see above). */}
          <div className="hidden [@container(max-height:28rem)]:contents">
            <NavigationServicesMenu actions={serviceActions} />
          </div>
          {showSearch && (
            <Tooltip
              disabled={!desktop}
              events={{ hover: true, focus: true, touch: false }}
              label={
                <Group gap={6} wrap="nowrap">
                  {t('Search')}
                  <Kbd size="xs">/</Kbd>
                </Group>
              }
            >
              <DockButton
                label={t('Search')}
                icon={<Search size={18} aria-hidden />}
                aria-keyshortcuts="/ Control+K Meta+K"
                onClick={spotlight.open}
              />
            </Tooltip>
          )}
          {resume && (
            <DockButton
              label={resume.label}
              icon={<Route size={18} aria-hidden />}
              onClick={() => onRun(resume)}
            />
          )}
        </Paper>
      )}
    </div>
  )
}

/** End edge: the map's tools, then the voice. */
function EndEdge({
  framing,
  onFramingChange,
  tooltip,
  sensors,
  assistantSlot,
}: {
  framing?: MapFraming
  onFramingChange?: (framing: MapFraming) => void
  tooltip: boolean
  sensors: Sensors
  assistantSlot?: React.Ref<HTMLDivElement>
}) {
  return (
    <div className="col-start-3 row-start-1 flex flex-col items-end gap-2 justify-self-end [@container(max-height:8rem)]:flex-row [@container(max-height:8rem)]:items-center">
      {framing && onFramingChange && (
        <FramingTool framing={framing} onChange={onFramingChange} tooltip={tooltip} />
      )}
      <GuidanceSettings
        settings={sensors.settings}
        gpsError={sensors.gps.error}
        compass={sensors.compass}
      />
      <div ref={assistantSlot} className="pointer-events-auto empty:hidden" />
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
    actions.push({
      id: 'wheelchair',
      label: t('Wheelchair route'),
      Icon: Accessibility,
      color: ACCESSIBILITY_COLOR,
      active: search.get('mobility') === 'wheelchair',
      onSelect: () => runId('wheelchair'),
      toggle: true,
    })
  }
  return actions
}
