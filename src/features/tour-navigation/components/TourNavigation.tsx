'use client'

/**
 * The navigation page layout: map, header, directions strip, controls and
 * panels, composed from `use-navigation-page` / `use-tour-navigation`.
 * Rendered by `TourNavigationShell` (feature: Tour navigation,
 * docs/tour-navigation.md).
 */

import { NavigationAssistant } from '@/features/assistant/components/NavigationAssistant'
import { Museum, Tour } from '@/payload-types'
import {
  AppShellFooter,
  AppShellMain,
  AppShellMainProps,
  Box,
  Button,
  Center,
  Text,
} from '@mantine/core'
import { spotlight } from '@mantine/spotlight'
import { Suspense, useMemo, useState, type ComponentProps, type ReactNode, type Ref } from 'react'
import { useNavigationPage } from '../hooks/use-navigation-page'
import { useMapOverlays } from '../hooks/use-map-overlays'
import { MuseumMap } from './MuseumMap'
import { mapNodes } from '@/features/map-editor/museum-plugin/markers-in-map'
import { entranceFloors } from './EntrancePins'
import { FloorEntrances } from './FloorEntrances'
import { MapLoading } from '@/features/map/components/MapLoading'
import { NavigationControls, type MapFraming } from './NavigationControls'
import {
  DOCK_VOICE_SIZE,
  DockFind,
  DockFloorConfirm,
  DockLead,
  NavigationDock,
} from './NavigationDock'
import { FloorSwitch } from './FloorSwitch'
import { pathOnFloor, useShownFloor } from '../hooks/use-shown-floor'
import { useNearestFrom } from '../hooks/use-nearest-from'
import { useFloorLabel } from '../hooks/use-floor-label'
import { useCanScanQr } from '@/hooks/use-can-scan-qr'
import { NavigationHeader } from './NavigationHeader'
import {
  assistantContext,
  destinationKey,
  useGuidance,
  useVoiceGuidance,
} from '../hooks/use-tour-navigation'
import { MuseumFloorplan } from '@/features/map-editor/components/MuseumFloorplan'
import { DirectionsBar, type DirectionsStatus } from './DirectionsBar'
import type { NavigationCommand } from '../lib/navigation-commands'
import { useIsGroupGuest } from '@/features/group-tours/components/GroupProvider'
import { NavigationProximity } from './NavigationProximity'
import { RemovedStopsModal } from './RemovedStopsModal'
import { NAVIGATION_ACTION_CLASS } from '../lib/navigation-touch'
import classes from './navigation-desktop.module.css'
import {
  tourHasQuiz as hasQuiz,
  tourQuizPath,
  type NavigationCatalogObject,
} from '@/features/tour-navigation/lib/tour-navigation'
import type { NavigationTourSummary } from './TourNavigationShell'
import { ProgressLink } from '@/components/mantine/ProgressLink'
import { useParams, useSearchParams } from 'next/navigation'
import { useTranslation } from 'react-i18next'

/** Mantine's `md`, where contextual modals dock as a side panel (navigation-desktop.module.css). */
const DOCKED_PANEL_FROM = '62em'

/**
 * The open panel docked on the right, if any: from md a work, content or stop
 * opens as a panel over the map (NavigationModal); below md it is a full dialog.
 */
const dockedPanel = () =>
  window.matchMedia(`(min-width: ${DOCKED_PANEL_FROM})`).matches
    ? document.querySelector(`.${classes.panelInner} > *`)
    : null

/** The tour (with its cursor) the map follows, or free navigation of the museum. */
export type NavigationPageScope =
  { kind: 'tour'; tour: Tour; step: number } | { kind: 'free'; museumId: string }

/**
 * Composes the map, search, scan, and route guidance: step-by-step directions
 * in the navbar, optional GPS progress, nearby suggestions, and the opt-in
 * voice assistant (the microphone button). Search, pills and the assistant all run the same
 * URL commands (`navigation-commands.ts`).
 *
 * In a tour it adds the ordered progress, the next stop as the default
 * destination, and the quiz. In free navigation (`scope.kind === 'free'`) the
 * header names the museum, there is no default destination, and the Spotlight
 * also lists the museum's tours to start one from here.
 *
 * From md up (desktop, kiosks, remote visits) the same pieces recompose for a
 * wide screen (`navigation-desktop.module.css`): the header content is capped
 * and centred, the floating controls gather bottom-left, the directions strip
 * keeps a bounded width, and contextual modals dock on the right below the
 * header, whose height this component publishes for them.
 */
export const TourNavigationPage = ({
  scope,
  museum,
  catalog,
  tours = [],
}: {
  scope: NavigationPageScope
  museum: Museum
  catalog: NavigationCatalogObject[]
  tours?: NavigationTourSummary[]
} & Omit<AppShellMainProps, 'step'>) => {
  const {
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
    mapRouteProps,
    tourEntranceName,
    positioned,
    guest,
    navMesh,
    settings,
    sensors,
    proximityScopeKey,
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
  } = useNavigationPage({ scope, museum, catalog, tours })
  const { footerRef, measuredHeaderRef, controlsRow, servicesColumn, topRow, overlays } =
    useMapOverlays(dockedPanel)
  const { t } = useTranslation('tour-navigation')
  const { previewEntranceId } = mapRouteProps
  // The entrance the map guessed as the start (its ghost avatar stands
  // there): named on the map and offered first in "Where are you starting from?".
  const guessedEntranceId = route?.startEntranceId ?? previewEntranceId ?? null
  const guessedEntranceName = entrances.find(({ id }) => id === guessedEntranceId)?.name
  // How the camera frames the journey: the visitor's start on entering (the
  // avatar large enough to find), the whole route on request. `nonce` makes
  // a repeated choice reframe (after the visitor panned away).
  const [framing, setFraming] = useState<{ mode: MapFraming; nonce: number }>({
    mode: 'start',
    nonce: 0,
  })
  // A new journey (another destination, a new position) opens on its start again.
  const journeyKey = `${currentObjectId ?? ''}>${destinationKey(destination)}`
  const [framedJourney, setFramedJourney] = useState(journeyKey)
  if (framedJourney !== journeyKey) {
    setFramedJourney(journeyKey)
    setFraming((current) => ({ mode: 'start', nonce: current.nonce + 1 }))
  }
  // "Nearest" toilets or exit: from where the visitor is when they ask.
  const nearestFrom = useNearestFrom(journeyKey, guidance.position)
  // The floor the map shows (3D and plan alike): the visitor's, or another
  // they chose to look at, until they re-centre or change floor.
  // (`guidance.position` already falls back to the route's start.)
  const floors = rooms.floors ?? []
  const shownFloor = useShownFloor(floors, guidance.position)
  const floorLevelId = shownFloor.shownId
  const onVisitorFloor = !floorLevelId || floorLevelId === shownFloor.visitorId
  // Where the assistant shows what it hears and answers: above the controls.
  const [voiceSlot, setVoiceSlot] = useState<HTMLDivElement | null>(null)

  // The landing: until the visitor says where they start, the 3D map itself
  // asks, with a pin at every entrance and the rest of the map dimmed
  // (EntrancePins). Not on the 2D plan (it has no DOM pins) nor for group
  // guests (the host's position is theirs).
  const landing = status === 'no-position' && !guest && !planView && entrances.length > 0
  const pickEntrance = (id: string) => setNavigation('at', id)
  // Entrances on other floors than the pinned one: chips at the map's edge,
  // read from the stored map, so they don't wait for the 3D viewer. Only
  // during the landing, and not again on every GPS fix or compass reading.
  const otherFloors = useMemo(
    () =>
      landing
        ? entranceFloors(mapNodes(museum.map) ?? {}, entrances, guessedEntranceId).others
        : [],
    [landing, museum.map, entrances, guessedEntranceId],
  )
  const entrancePins = landing
    ? { entrances, guessedId: guessedEntranceId, onPick: pickEntrance }
    : null

  // GPS notices about the works around. A guessed entrance is never treated
  // as the visitor's position; group guests keep following the host,
  // including `at`.
  const proximity = !guest && positioned && currentObjectId && settings.gpsMode !== 'off' && (
    <NavigationProximity
      point={guidance.estimate}
      levelId={shownFloor.visitorId}
      heading={sensors.compass.heading}
      rooms={rooms}
      catalog={catalog}
      nextId={nextObjectId}
      currentId={currentObjectId}
      tourObjectIds={tourObjectIds}
      discoveries={settings.suggestions}
      scopeKey={proximityScopeKey}
      onOpen={(id) => runId(`object:${id}`)}
      onConfirm={(id) => setNavigation('at', id)}
    />
  )

  return (
    <>
      <NavigationHeader
        ref={measuredHeaderRef}
        tour={tour}
        step={step}
        museumName={museum.name}
        stopObjectId={defaultDestination}
        rooms={rooms}
        entranceLabel={tourEntranceName}
        notes={notes}
      />

      {/* Stops that stopped being visitable while this tab followed the tour. */}
      {tour && <RemovedStopsModal tour={tour} step={step} />}

      <NavigationStage
        landing={landing}
        floorEntrances={landing && <FloorEntrances entrances={otherFloors} onPick={pickEntrance} />}
        map={
          museumMap.parsed && (
            <MuseumMap
              map={museumMap.parsed}
              h="100%"
              w="100%"
              navMesh={navMesh}
              currentObjectId={currentObjectId}
              destination={destination}
              nearestFrom={nearestFrom}
              position={guidance.position}
              path={guidance.path}
              destinationLabel={destinationLabel}
              overlays={overlays}
              {...mapRouteProps}
              framing={framing}
              ghostLabel={
                guessedEntranceName
                  ? t('{{entrance}}: start here?', { entrance: guessedEntranceName })
                  : null
              }
              entrancePins={entrancePins}
              levelId={floorLevelId}
              floors={floors}
              rooms={rooms.rooms}
              onObjectClick={(id) => runId(`object:${id}`)}
              // Under the floor plan the 3D map stays mounted (routes are
              // computed on its meshes) but draws no frames, and is hidden
              // with its DOM labels, which would float over the plan.
              renderPaused={planView}
              className={planView ? 'invisible' : undefined}
            />
          )
        }
        plan={
          planView &&
          museumMap.parsed && (
            <MuseumFloorplan
              // As on the 3D map: the avatar waits at the route's start. The
              // plan draws one floor: the visitor only on theirs, the route's
              // stretch on the floor shown.
              position={onVisitorFloor ? guidance.position : null}
              path={pathOnFloor(guidance.path ?? route?.path ?? null, floors, floorLevelId)}
              levelId={floorLevelId}
              // A guessed start (no start at all draws no visitor disc).
              estimated={route?.confirmed === false}
              catalog={catalog}
              roots={museumMap.parsed.rootNodeIds}
            />
          )
        }
        controls={
          <NavigationControls
            museum={museum}
            commands={commands}
            nearby={nearbyCommands}
            onRun={run}
            services={markers.services}
            exits={markers.exitEntrances}
            sensors={sensors}
            proximity={proximity}
            planAvailable={Boolean(museumMap.parsed)}
            positioned={positioned}
            framing={route?.start ? framing.mode : undefined}
            onFramingChange={(mode) => {
              // "Back to my position" brings the map back to their floor too.
              if (mode === 'start') shownFloor.follow()
              setFraming((current) => ({ mode, nonce: current.nonce + 1 }))
            }}
            floorSwitch={
              <FloorSwitch
                floors={floors}
                shownId={shownFloor.shownId}
                visitorId={shownFloor.visitorId}
                onChange={shownFloor.choose}
              />
            }
            bottomRowRef={controlsRow}
            servicesColumnRef={servicesColumn}
            topRowRef={topRow}
            voiceSlot={setVoiceSlot}
          />
        }
      />

      <NavigationFooter
        ref={footerRef}
        museum={museum}
        tour={tour}
        step={step}
        notes={notes}
        guidance={guidance}
        destination={destination && destinationName}
        settings={settings}
        commands={commands}
        onCommand={runId}
        onRun={run}
        positioned={positioned}
        status={status}
        // A completed tour with a quiz offers it right where "Tour completed" shows.
        action={
          tour && complete && hasQuiz(tour) && !guest && <QuizAction tour={tour} step={step} />
        }
        voiceGuidance={settings.voiceGuidance && positioned}
        positionPrompt={positionPrompt && { ...positionPrompt, onMap: landing }}
        startEntranceId={guessedEntranceId}
        voiceSlot={voiceSlot}
      />
    </>
  )
}

/**
 * The map and, over it, the floating controls: only the space between the
 * measured bars belongs to them.
 */
function NavigationStage({
  map,
  plan,
  controls,
  landing,
  floorEntrances,
}: {
  map: ReactNode
  /** Pascal's 2D floor plan, drawn over the (paused) 3D map when chosen. */
  plan: ReactNode
  controls: ReactNode
  /** The landing: the map dims around the entrance pins. */
  landing: boolean
  /** The landing's entrances on other floors, at the map's end edge. */
  floorEntrances?: ReactNode
}) {
  const { t } = useTranslation('tour-navigation')
  return (
    <AppShellMain
      h="100dvh"
      className={`overflow-hidden pb-[var(--navigation-footer-height,4rem)] ${classes.stage}`}
    >
      <Box pos="relative" h="100%">
        <Suspense fallback={<MapLoading />}>
          {map || (
            // Fills the area between the bars (like the controls overlay below),
            // so the message is centred in view instead of hiding under the header.
            <Center className="absolute inset-x-0 bottom-0 top-[var(--navigation-header-height,7rem)] px-(--mantine-spacing-md)">
              <Text c="dimmed" ta="center">
                {t('Map not available')}
              </Text>
            </Center>
          )}
        </Suspense>
        {plan}
        {/* The landing's scrim: over the map and its room names (z ≤ 10),
            under the entrance pins (27–29) and the controls (30); it takes
            no pointer events, so the map still pans. It steps the map back
            around the pins, darker towards the edges, fading with the
            question. */}
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 z-15 bg-[radial-gradient(ellipse_at_50%_50%,transparent_25%,rgb(0_0_0/0.38)_80%)] opacity-0 transition-opacity duration-320 ease-[cubic-bezier(0.16,1,0.3,1)] data-on:opacity-100 motion-reduce:transition-none"
          data-on={landing || undefined}
        />
        {/* Entrances on other floors: centred on the map's end edge, clear
            of the map tools (top start) and the dock (bottom centre). */}
        {floorEntrances && (
          <div className="pointer-events-none absolute end-(--mantine-spacing-md) bottom-0 top-[var(--navigation-header-height,7rem)] z-30 flex items-center">
            {floorEntrances}
          </div>
        )}
        {/* z-30: above the map's DOM labels and markers (room names ≤ 10,
            service badges ≤ 20, the avatar's "You" ≤ 26, via drei's
            `zIndexRange`), below the app shell's bars (z 100), so a notice or
            a control is never crossed by a label. */}
        <div
          className={`pointer-events-none absolute inset-x-0 bottom-0 top-[var(--navigation-header-height,7rem)] z-30 min-h-0 ${classes.overlay}`}
        >
          {controls}
        </div>
      </Box>
    </AppShellMain>
  )
}

/**
 * The navigation dock (`NavigationDock`): the voice, the walk (the
 * directions strip and the way forward) and find (QR, search, back to the
 * tour route). Below md it is the bottom bar, edge to edge; from md its
 * groups float over the map (navigation-desktop.module.css). Voice guidance
 * speaks each step from here; the assistant's button is the dock's voice
 * circle, and what it hears and answers shows above the controls
 * (`voiceSlot`), so it never squeezes the directions.
 */
function NavigationFooter({
  ref,
  museum,
  tour,
  step,
  notes,
  guidance,
  destination,
  settings,
  commands,
  onCommand,
  onRun,
  positioned,
  status,
  action,
  voiceGuidance,
  positionPrompt,
  startEntranceId,
  voiceSlot,
}: {
  ref: Ref<HTMLElement>
  museum: Museum
  tour: Tour | null
  step: number
  notes: string[]
  guidance: ReturnType<typeof useGuidance>['guidance']
  /** The destination's name, empty or null when none is chosen. */
  destination: string | null | false
  settings: ReturnType<typeof useGuidance>['settings']
  commands: NavigationCommand[]
  onCommand: (id: string) => void
  onRun: (command: NavigationCommand) => void
  /** Whether the visitor said where they are: the way forward waits for it. */
  positioned: boolean
  status: DirectionsStatus | null
  action: ReactNode
  voiceGuidance: boolean
  positionPrompt: ComponentProps<typeof DirectionsBar>['positionPrompt']
  /** The entrance the route is previewed from, offered first in "Where are you starting from?". */
  startEntranceId: string | null | undefined
  voiceSlot: HTMLElement | null
}) {
  const { lng } = useParams<{ lng: string }>()
  const guest = useIsGroupGuest()
  const canScan = useCanScanQr()
  const destinationName = destination || ''
  const { sentence, speech, currentStep } = useVoiceGuidance({
    guidance,
    destinationName,
    enabled: voiceGuidance,
  })
  const command = (id: string) => commands.find((item) => item.id === id)
  // The way forward only once the visitor has a position: before that the
  // landing asks where they start, and nothing else competes with it.
  const lead = positioned ? (command('arrived') ?? command('next-stop')) : undefined
  // At a floor step with the stair or lift ahead, "I'm on floor N" floats
  // over the map in the lead's stead: arriving on that floor is what moves
  // the visit on. Any step can be the shown one, so a visitor whose GPS lags
  // can still say they took the ride.
  const floorLabel = useFloorLabel()
  const shownStep = guidance.steps[guidance.current]
  // Only the floor step of the ride ahead: one read ahead (›) names a floor
  // `confirmFloor` would not put the visitor on.
  const floorStep =
    positioned && shownStep?.kind === 'floor' && guidance.confirms(shownStep) ? shownStep : null
  // "I'm by a work" only where the device can scan (a touch screen with a
  // camera); group guests lack the command, as the host leads.
  const scan = canScan ? command('scan') : undefined
  // Only the question while it is open: folded ("Hide"), or with no question
  // to ask, the voice and find come back (search, QR), the visitor's other
  // ways to say where they are.
  const asking = status === 'no-position' && Boolean(positionPrompt?.opened)
  return (
    <AppShellFooter ref={ref} className={`h-auto rounded-t-md ${classes.footer}`}>
      <div className="px-(--mantine-spacing-xs) py-1 from-md:p-0">
        <NavigationDock
          asking={asking}
          voice={
            <NavigationAssistant
              enabled={settings.assistant}
              onEnable={() => settings.setAssistant(true)}
              commands={commands.map(({ id, label, description }) => ({ id, label, description }))}
              context={assistantContext({
                museum,
                tour,
                step,
                destination: destination || null,
                direction: currentStep ? sentence(currentStep, destinationName) : null,
                notes,
                guest,
              })}
              language={lng}
              speech={speech}
              onCommand={onCommand}
              stripSlot={voiceSlot}
              size={DOCK_VOICE_SIZE}
            />
          }
          walk={
            <>
              <div className="min-w-0 flex-[1_1_14rem]">
                <DirectionsBar
                  steps={guidance.steps}
                  current={guidance.current}
                  onCurrentChange={guidance.setCurrent}
                  destination={destinationName}
                  status={status}
                  // Search lists the museum's objects; each one's modal offers
                  // "set as my position" and "go here".
                  onSearch={spotlight.open}
                  action={action}
                  positionPrompt={
                    positionPrompt && { ...positionPrompt, startEntranceId, scan: canScan }
                  }
                  dense
                />
              </div>
              {floorStep ? (
                // On a phone, over the map, centred just above the dock:
                // where the eye already is when the step changes, and never a
                // row of its own among the map's tools. From md the walk card
                // has room beside the step, so it takes the lead's place
                // there, the answer next to the step that asks it.
                <div className="pointer-events-none absolute inset-x-0 bottom-full flex justify-center pb-(--mantine-spacing-sm) from-md:pointer-events-auto from-md:static from-md:justify-end from-md:pb-0">
                  <DockFloorConfirm
                    floor={floorLabel(floorStep.to)}
                    direction={floorStep.direction}
                    onConfirm={guidance.confirmFloor}
                  />
                </div>
              ) : (
                lead && (
                  // Beside the step when there is room, a full row under it on a phone.
                  <div className="flex grow justify-end from-md:grow-0 phone-landscape:grow-0">
                    <DockLead lead={lead} stopNumber={tour ? step + 1 : null} onRun={onRun} />
                  </div>
                )
              )}
            </>
          }
          find={
            <DockFind
              scan={scan}
              resume={command('resume-tour')}
              onRun={onRun}
              onSearch={spotlight.open}
            />
          }
        />
      </div>
    </AppShellFooter>
  )
}

/** A completed tour with a quiz offers it right where "Tour completed" shows. */
function QuizAction({ tour, step }: { tour: Tour; step: number }) {
  const { t } = useTranslation('tour-navigation')
  const { lng } = useParams<{ lng: string }>()
  const search = useSearchParams()
  return (
    <Button
      size="sm"
      className={NAVIGATION_ACTION_CLASS}
      color="museum.8"
      autoContrast
      component={ProgressLink}
      href={tourQuizPath(lng, tour.id, step, search.toString())}
    >
      {t('Take the quiz')}
    </Button>
  )
}
