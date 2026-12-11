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
  Group,
  Text,
} from '@mantine/core'
import { spotlight } from '@mantine/spotlight'
import { Suspense, type ComponentProps, type ReactNode, type Ref } from 'react'
import { useNavigationPage } from '../hooks/use-navigation-page'
import { useMapOverlays } from '../hooks/use-map-overlays'
import { MuseumMap } from './MuseumMap'
import { MapLoading } from '@/features/map/components/MapLoading'
import { NavigationControls } from './NavigationControls'
import { NavigationHeader } from './NavigationHeader'
import { assistantContext, useGuidance, useVoiceGuidance } from '../hooks/use-tour-navigation'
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
    asking,
    destinationName,
    complete,
  } = useNavigationPage({ scope, museum, catalog, tours })
  const { footerRef, measuredHeaderRef, controlsRow, topRow, overlays } =
    useMapOverlays(dockedPanel)

  // GPS notices about the works around. A guessed entrance is never treated
  // as the visitor's position; group guests keep following the host,
  // including `at`.
  const proximity = !guest && positioned && currentObjectId && settings.gpsMode !== 'off' && (
    <NavigationProximity
      point={guidance.estimate}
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
        map={
          museumMap.parsed && (
            <MuseumMap
              map={museumMap.parsed}
              h="100%"
              w="100%"
              navMesh={navMesh}
              currentObjectId={currentObjectId}
              destination={destination}
              position={guidance.position}
              path={guidance.path}
              destinationLabel={destinationLabel}
              overlays={overlays}
              {...mapRouteProps}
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
              // As on the 3D map: the avatar waits at the route's start.
              position={guidance.position ?? route?.start ?? null}
              path={guidance.path ?? route?.path ?? null}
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
            asking={asking}
            bottomRowRef={controlsRow}
            topRowRef={topRow}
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
        status={status}
        // A completed tour with a quiz offers it right where "Tour completed" shows.
        action={
          tour && complete && hasQuiz(tour) && !guest && <QuizAction tour={tour} step={step} />
        }
        voiceGuidance={settings.voiceGuidance && positioned}
        positionPrompt={positionPrompt}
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
}: {
  map: ReactNode
  /** Pascal's 2D floor plan, drawn over the (paused) 3D map when chosen. */
  plan: ReactNode
  controls: ReactNode
}) {
  const { t } = useTranslation('tour-navigation')
  return (
    <AppShellMain h="100dvh" className="overflow-hidden pb-[var(--navigation-footer-height,4rem)]">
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
        {/* z-20: above the map's DOM labels (room names, "You", z ≤ 10 via
            drei's `zIndexRange`), below the app shell's bars (z 100), so a
            notice or a control is never crossed by a label. */}
        <div className="pointer-events-none absolute inset-x-0 bottom-0 top-[var(--navigation-header-height,7rem)] z-20 min-h-0">
          {controls}
        </div>
      </Box>
    </AppShellMain>
  )
}

/**
 * The directions strip: the steps (or the status that replaces them) and the
 * voice assistant's button. It uses the remaining width; the button keeps its
 * intrinsic target size instead of reserving a fifth of a narrow screen, and
 * active guidance places the button beside its arrows at enlarged text, leaving
 * the entire footer width for the sentence. Voice guidance speaks each step
 * from here.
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
  status,
  action,
  voiceGuidance,
  positionPrompt,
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
  status: DirectionsStatus | null
  action: ReactNode
  voiceGuidance: boolean
  positionPrompt: ComponentProps<typeof DirectionsBar>['positionPrompt']
}) {
  const { lng } = useParams<{ lng: string }>()
  const guest = useIsGroupGuest()
  const destinationName = destination || ''
  const { sentence, speech, currentStep } = useVoiceGuidance({
    guidance,
    destinationName,
    enabled: voiceGuidance,
  })
  const assistant = (
    <Group className="ml-auto shrink-0" justify="end">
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
      />
    </Group>
  )
  return (
    <AppShellFooter ref={ref} className="h-auto rounded-t-md">
      <Group className={`min-h-16 py-1 ${classes.footerRow}`} px="xs" gap="xs" align="center">
        <Box className={`min-w-0 basis-64 grow ${classes.directions}`}>
          <DirectionsBar
            trailingControl={assistant}
            steps={guidance.steps}
            current={guidance.current}
            onCurrentChange={guidance.setCurrent}
            destination={destinationName}
            status={status}
            // Search lists the museum's objects; each one's modal offers
            // "set as my position" and "go here".
            onSearch={spotlight.open}
            action={action}
            positionPrompt={positionPrompt}
          />
        </Box>
      </Group>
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
