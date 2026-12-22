'use client'

/**
 * The museum map: Pascal's 3D viewer plus the route, avatar, destination flag
 * and work markers (feature: Tour navigation, docs/tour-navigation.md).
 * Rendered by `TourNavigation`; reports the computed route back through
 * `use-navigation-route` and `use-route-guidance`. Client-only (WebGL).
 */

import { Avatar, AVATAR_FACE_HEIGHT } from '@/features/tour-navigation/components/Avatar'
import { useWalkTo } from '@/features/tour-navigation/hooks/use-walk-to'
import { MapViewer } from '@/features/map/components/MapViewer'
import {
  AVATAR_LABEL_Z_RANGE,
  MapLabel,
  MapLabelDeclutter,
  RoomLabels,
} from '@/features/map-editor/components/RoomLabels'
import {
  museumObjectId,
  type NavigationDestination,
} from '@/features/tour-navigation/lib/tour-navigation'
import { emitter, sceneRegistry, useScene, type ItemEvent, type LevelNode } from '@pascal-app/core'
import { useGLTF, type CameraControlsImpl } from '@react-three/drei'
import { extend, useFrame, useThree } from '@react-three/fiber'
import type { NavMesh, Vec3 } from 'navcat'
import {
  Suspense,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ComponentProps,
  type RefObject,
} from 'react'
import { useTranslation } from 'react-i18next'
import { useIsGroupGuest } from '@/features/group-tours/components/GroupProvider'
import { LineGeometry } from 'three/addons/lines/LineGeometry.js'
import { Line2 } from 'three/addons/lines/webgpu/Line2.js'
import { Line2NodeMaterial } from 'three/webgpu'
import { Box3, Color, Vector3, type Group, type Object3D, type PerspectiveCamera } from 'three'
import { journeyView, overlayInsets } from '@/features/tour-navigation/lib/journey-view'
import { isRouteUnavailable, resolveMuseumRoute } from '@/features/tour-navigation/lib/museum-route'
import type { RouteRides } from '@/features/tour-navigation/lib/navigation'
import { outlinedWorks } from '@/features/tour-navigation/lib/work-outlines'
import { useMantineTheme } from '@mantine/core'
import { useViewer } from '@pascal-app/viewer'
import { usePathname } from 'next/navigation'
import { showMapAzimuth } from '@/features/map/lib/map-azimuth'
import { EntrancePins } from './EntrancePins'
import { onLevelAt, type Floor, type Room } from '@/features/museums/lib/museum-rooms'
import { pathOnFloor, shownFloorFocus } from '../hooks/use-shown-floor'
import { useRegistryRevision } from '../hooks/use-registry-revision'

/** A destination flag is drawn at hero-glTF scale (~1.3 m); keep it knee-high. */
const DESTINATION_FLAG_SCALE = 0.7

/** How strongly Pascal's outline pass draws the works' outline (its editor uses 3). */
const WORK_OUTLINE_STRENGTH = 2

/** Metres from the avatar's face height up to its "You" label: clear of the head. */
const AVATAR_LABEL_GAP = 0.7

/**
 * Camera framing the journey (see `FrameJourney`): never closer than this to
 * its target, so the avatar reads clearly while the rooms around it still
 * read as a plan (metres; polar angle from the vertical, so ~50° looks down
 * at the floor plan at a slant).
 */
const MIN_VIEW_DISTANCE = 20
const VIEW_POLAR = 0.88
/**
 * The start framing (how navigation opens, `FrameJourney`): the avatar and
 * the room around it, close enough to find the avatar at a glance, with the
 * first metres of the route to show which way it leaves (navigation apps
 * open on the user, the overview is a tap away).
 */
const START_VIEW_DISTANCE = 11
const START_ROUTE_METRES = 8
/** Milliseconds a resized canvas must hold still before the journey is reframed. */
const RESIZE_SETTLE_MS = 120
/** Metres of floor kept around the framed journey, so its ends never touch an edge. */
const JOURNEY_MARGIN = 2
/**
 * Pixels kept free beside the framed journey, so the labels centred on its
 * ends ("You", the destination's name, up to 12rem wide) stay on screen:
 * about half a label, never more than a fifth of a narrow canvas's width.
 */
const LABEL_GUTTER = { side: 96, sideShare: 0.2, top: 32 }

/** Metres from the floor up to the destination's label: above the flag (~0.9 m). */
const DESTINATION_LABEL_HEIGHT = 1.6

/**
 * The route line leaves the avatar from its edge instead of its centre,
 * where it would run through the body (metres, in plan).
 */
const PATH_START_CLEARANCE = 0.45

/**
 * The route from the pinned position (`at`: a work or an entrance; else, with a destination, the entrance guessed for a preview) to the
 * destination. `start` is the pin, never the live GPS position: the live
 * position and the part of the route ahead of it are derived from this in
 * `useRouteGuidance` and handed back to the map (`position`, `path`).
 */
export type MuseumRoute = {
  path: Vec3[] | null
  /** What each `path` point boards (`RouteRides`), as navcat found the path. */
  rides?: RouteRides | null
  start: Vec3 | null
  end: Vec3 | null
  target: [number, number] | null
  /** Whether `start` is the visitor's confirmed position, not an entrance guessed for a preview. */
  confirmed: boolean
  /** The guessed entrance's id while `start` is a guess (the prompt offers it first). */
  startEntranceId?: string | null
  /**
   * The visitor's confirmed position: `start` when confirmed, else null. What
   * the GPS anchors on and nearby suggestions start from read this, never
   * `start`, so a guessed entrance can't pass for the visitor.
   */
  position: Vec3 | null
  /**
   * The destination isn't on this map at all (a work of another museum, or
   * one taken off it since a link was shared; a service nobody placed): no
   * route can ever reach it.
   */
  destinationMissing?: boolean
  /**
   * The service or exit marker `end` stands at: "Toilets" routes to the
   * closest ones, and the directions must name those (`useDestinationName`).
   */
  endMarkerId?: string | null
}

/**
 * Connects Pascal's scene to tour semantics: clicks resolve by ItemNode asset ID,
 * while `at` / `to` / `service` / `exit` become navmesh positions for the
 * visitor's route. Services and entrances/exits are Pascal marker nodes, so the
 * route is resolved from their live meshes just like museum objects.
 */
export function MuseumMap({
  map,
  navMesh,
  currentObjectId,
  destination,
  onObjectClick,
  onRouteUnavailable,
  onRouteChange,
  position,
  path,
  destinationLabel,
  previewEntranceId,
  nearestFrom,
  overlays,
  framing = { mode: 'route', nonce: 0 },
  ghostLabel,
  entrancePins,
  renderPaused,
  levelId,
  floors,
  rooms,
  ...props
}: ComponentProps<typeof MapViewer> & {
  navMesh?: NavMesh | null
  currentObjectId?: string | null
  destination?: NavigationDestination | null
  onObjectClick?: (id: string) => void
  onRouteUnavailable?: (unavailable: boolean) => void
  /**
   * Reports the resolved route so the page can build directions from it:
   * the path, its start, and the destination's own plan centre [x, z]
   * (the path ends beside the destination, not inside it), and the entrance
   * it starts from, which the progress bar mirrors.
   */
  onRouteChange?: (route: MuseumRoute | null) => void
  /** The live position (pin moved by GPS) where the avatar stands; the pin if absent. */
  position?: Vec3 | null
  /** The route still ahead of the live position; the whole route if absent. */
  path?: Vec3[] | null
  /** Written over the destination's flag, e.g. "Stop 2 · Giotto signs his name". */
  destinationLabel?: string | null
  /**
   * The entrance to preview the route from while the visitor hasn't said
   * where they are: the tour's own at its start, else none (the entrance
   * nearest the destination). See `routeStart`.
   */
  previewEntranceId?: string | null
  /**
   * Where the nearest service or exit is measured from (`useNearestFrom`):
   * the visitor's live position when they asked; the confirmed one if absent.
   */
  nearestFrom?: Vec3 | null
  /** The UI drawn over the map: the camera frames the journey between them. */
  overlays?: MapOverlays
  /**
   * What the camera frames (`FrameJourney`): the visitor's start or the
   * whole route; a new `nonce` frames it again.
   */
  framing?: JourneyFraming
  /** The guessed start's label, naming its entrance ("Main entrance: start here?"). */
  ghostLabel?: string | null
  /**
   * "Where are you starting from?" answered on the map (`EntrancePins`):
   * every placed entrance a button at its door. While they show, the
   * ghost avatar drops its label, which the guessed entrance's pin says.
   */
  entrancePins?: ComponentProps<typeof EntrancePins> | null
  /** The floor shown (`useShownFloor`): the floors above it are hidden. None on a one-floor map. */
  levelId?: string | null
  /** The map's floors (`useShownFloor`), to tell which floor a point is on. */
  floors?: readonly Floor[]
  /** The map's rooms: a floor the journey never reaches is framed by its rooms. */
  rooms?: readonly Room[]
}) {
  const [ready, setReady] = useState(false)
  const { t } = useTranslation('tour-navigation')
  const guest = useIsGroupGuest()
  // The outline in the museum's own colour (its primary, DESIGN.md → The
  // Museum Primary Rule), steady rather than pulsing like the editor's hover:
  // it marks what is a work, it doesn't call for attention. Pascal adds the
  // colour onto the scene, so the hidden edges (behind a wall) get black,
  // which adds nothing: only the visible outline shows.
  const museumColor = useMantineTheme().colors.museum?.[6]
  // The work open in the object modal, read here: router hooks belong
  // outside the 3D canvas.
  const openedObjectId = /\/object\/([^/]+)$/.exec(usePathname())?.[1] ?? null
  const workOutlineStyles = useMemo(
    () => ({
      default: {
        visibleColor: new Color(museumColor ?? '#228be6').getHex(),
        hiddenColor: 0x00_00_00,
        strength: WORK_OUTLINE_STRENGTH,
        pulse: false,
      },
    }),
    [museumColor],
  )
  useObjectClicks(onObjectClick)

  // A route missing an end it should have (the confirmed entrance or work,
  // the destination) is resolved again when new scene objects register: a
  // marker's renderer can load after the scene says it is ready.
  const [incomplete, setIncomplete] = useState(false)
  const registryRevision = useRegistryRevision(incomplete)
  const route = useMemo(
    (): MuseumRoute | null =>
      ready && navMesh
        ? resolveMuseumRoute(navMesh, {
            currentObjectId,
            destination,
            previewEntranceId,
            nearestFrom,
          })
        : null,
    // `registryRevision`: no input of the resolution, its trigger.
    [
      ready,
      navMesh,
      currentObjectId,
      destination,
      previewEntranceId,
      nearestFrom,
      registryRevision,
    ],
  )
  const missingEnd = Boolean(
    route &&
    ((currentObjectId && !route.confirmed) ||
      (destination && !route.end && !route.destinationMissing)),
  )
  if (missingEnd !== incomplete) setIncomplete(missingEnd)

  useEffect(() => {
    onRouteChange?.(route)
  }, [route, onRouteChange])

  // A map with no saved navmesh has no route to find: saying so beats
  // "Finding your route" for ever.
  const unavailable = isRouteUnavailable({
    ready,
    navMesh,
    hasDestination: Boolean(destination),
    route,
  })
  useEffect(() => {
    onRouteUnavailable?.(unavailable)
  }, [unavailable, onRouteUnavailable])

  // Only what stands on the floor shown is drawn, as on the 2D plan: the
  // avatar, the destination and the route's stretch on another floor would
  // float over this one (Pascal hides the levels above; our markers and DOM
  // labels ignore that), e.g. a destination upstairs named over the hall.
  // `levelId` is null on a one-floor map (`useShownFloor`): everything shows.
  const shownAt = onLevelAt(floors, levelId)
  const onShownFloor = (point: Vec3 | null | undefined) => !point || shownAt(point)
  const fullPath = path ?? route?.path ?? null
  const shownPaths = pathOnFloor(fullPath, floors ?? [], levelId ?? null)
  // A group guest can't answer "Are you here?" (the host's position is
  // theirs): their ghost just names the entrance.
  const avatarLabel = route?.confirmed
    ? t('You')
    : entrancePins
      ? null
      : guest
        ? t('Entrance')
        : (ghostLabel ?? t('Are you here?'))
  return (
    <MapViewer
      map={map}
      {...props}
      // Paused only once the scene is built: routes are computed on its
      // meshes, so a map opened under the floor plan still draws them once.
      renderPaused={Boolean(renderPaused) && ready}
      selectionManager="custom"
      onSceneReadyChange={setReady}
      hoverStyles={workOutlineStyles}
    >
      {/* Every work outlined, so artworks stand apart from walls and
          furniture at a glance. */}
      {ready && <WorkOutlines opened={openedObjectId} levelId={levelId} />}
      {levelId && <ShownLevel levelId={levelId} />}
      {route?.start && onShownFloor(position ?? route.start) && (
        // The avatar stands at the live position: the pin (last explicitly
        // confirmed position) moved by the GPS. A start that is only a
        // guess (an entrance, to preview a route) is a ghost asking whether
        // the visitor is there: a "you are here" must never be ambiguous.
        <WalkingAvatar
          point={position ?? route.start}
          label={avatarLabel}
          ghost={!route.confirmed}
        />
      )}
      {/* The camera follows the route, not every GPS step: re-centring on
          each fix would fight the visitor's own panning. */}
      {route && (
        <FrameJourney
          route={route}
          overlays={overlays}
          framing={framing}
          floors={floors}
          levelId={levelId}
          rooms={rooms}
        />
      )}
      <ReportCameraAzimuth paused={Boolean(renderPaused)} />
      {/* Room names over the plan, once the scene (and its zones) is ready. */}
      {ready && <RoomLabels levelId={levelId} />}
      {/* Zoomed out, room names that would pile onto other labels fade out. */}
      <MapLabelDeclutter />
      {ready && entrancePins && <EntrancePins {...entrancePins} />}
      {route?.end && onShownFloor(route.end) && (
        // The flag marks the chosen destination (object, service, or exit).
        <group position={route.end}>
          <Suspense fallback={null}>
            <DestinationFlag />
          </Suspense>
          {/* The destination's name over its flag, so the flag answers "where
              am I going?" by itself: in the text color (the museum color is
              the visitor's "You"). */}
          {destinationLabel && (
            <MapLabel
              position={[0, DESTINATION_LABEL_HEIGHT, 0]}
              className="max-w-[12rem] truncate text-(--mantine-color-text)"
              priority="fixed"
            >
              {destinationLabel}
            </MapLabel>
          )}
        </group>
      )}
      {shownPaths.map((stretch, index) => (
        <NavigationPath
          // Stretches keep their order along the route.
          key={index}
          // Only the stretch where the route starts clears the avatar.
          points={
            stretch[0] === fullPath?.[0] ? trimPathStart(stretch, PATH_START_CLEARANCE) : stretch
          }
          preview={!route?.confirmed}
        />
      ))}
    </MapViewer>
  )
}

/**
 * Outlines every work on the map with Pascal's own outline pass (the one its
 * editor draws around a hovered node), so no shader of ours is involved: the
 * works' scene objects go into the viewer's `outliner.hoveredObjects` and
 * `hoverStyles` (above) sets the look. The visitor map has no hover of its
 * own (`selectionManager="custom"`), so the list is ours alone.
 *
 * The work under the pointer and the one open in a modal (`…/object/ID`)
 * move to Pascal's other list, `selectedObjects`: its selection outline,
 * thicker and in Pascal's fixed colours (white, yellow behind walls), so the
 * work the visitor is pointing at or reading stands out from the rest.
 *
 * Pascal empties both lists whenever it rebuilds its pipeline (a new scene,
 * a lost GPU device), so they are refilled on the next frame when they no
 * longer match; checking length and first entry is enough for that.
 * Without WebGPU Pascal draws no post-processing and the works stay plain.
 */
function WorkOutlines({
  opened,
  levelId,
}: {
  opened: string | null
  /** The floor shown on a multi-floor map: works elsewhere stay unoutlined. */
  levelId: string | null | undefined
}) {
  const nodes = useScene((state) => state.nodes)
  const hovered = useHoveredWork()
  const { plain, focused } = useMemo(() => {
    const ids = outlinedWorks(nodes, { hovered, opened, levelId })
    const objects = (list: string[]) =>
      list.flatMap((id) => sceneRegistry.nodes.get(id) ?? []) as Object3D[]
    return { plain: objects(ids.plain), focused: objects(ids.focused) }
  }, [nodes, hovered, opened, levelId])
  useFrame(() => {
    const { outliner } = useViewer.getState()
    syncOutlined(outliner.hoveredObjects, plain)
    syncOutlined(outliner.selectedObjects, focused)
  })
  useEffect(
    () => () => {
      const { outliner } = useViewer.getState()
      outliner.hoveredObjects.length = 0
      outliner.selectedObjects.length = 0
    },
    [],
  )
  return null
}

/**
 * Shows the floor `levelId` with Pascal's own level display, the editor's:
 * the levels stacked, every level above the selected one hidden, so the
 * visitor sees the floor they are on (or looking at) and the floors below,
 * never a roof of upper floors over it. The level mode is set explicitly
 * because Pascal keeps it in localStorage (an editor session may have left
 * it exploded or solo). Selecting a level frames nothing: the camera stays
 * the journey's (`FrameJourney`). Undone on leaving, for the editor.
 */
function ShownLevel({ levelId }: { levelId: string }) {
  useEffect(() => {
    const viewer = useViewer.getState()
    if (viewer.levelMode !== 'stacked') viewer.setLevelMode('stacked')
    useViewer.setState({ hideLevelsAboveSelection: true })
    // A floor's id is its Pascal level's (`museum-rooms` reads the levels).
    viewer.setSelection({ levelId: levelId as LevelNode['id'] })
  }, [levelId])
  useEffect(
    () => () => {
      useViewer.setState({ hideLevelsAboveSelection: false })
      useViewer.getState().setSelection({ levelId: null })
    },
    [],
  )
  return null
}

/**
 * Pascal's outline list made to hold `objects`, rewritten only when it
 * differs. Item by item: moving from one work to another often keeps the
 * length and the first item while the works change.
 */
function syncOutlined(list: Object3D[], objects: Object3D[]) {
  if (list.length === objects.length && list.every((object, i) => object === objects[i])) return
  list.length = 0
  list.push(...objects)
}

/** The scene id of the work under the pointer (Pascal's `item:enter`/`leave`), if any. */
function useHoveredWork() {
  const [hovered, setHovered] = useState<string | null>(null)
  useEffect(() => {
    const enter = ({ node }: ItemEvent) => {
      if (museumObjectId(node)) setHovered(node.id)
    }
    const leave = ({ node }: ItemEvent) => {
      setHovered((current) => (current === node.id ? null : current))
    }
    emitter.on('item:enter', enter)
    emitter.on('item:leave', leave)
    return () => {
      emitter.off('item:enter', enter)
      emitter.off('item:leave', leave)
    }
  }, [])
  return hovered
}

/**
 * The avatar carried to `point` at walking pace (`useWalkTo`), facing the
 * way it walks.
 */
function WalkingAvatar({
  point,
  label,
  ghost,
}: {
  point: Vec3
  /** None while the entrance pins ask where the visitor starts. */
  label: string | null
  ghost: boolean
}) {
  const { group, heading } = useWalkTo(point)
  return (
    <group ref={group}>
      <HereRing ghost={ghost} />
      <Suspense fallback={null}>
        <Avatar heading={heading} ghost={ghost} />
      </Suspense>
      {/* "You": a map's "you are here", so a visitor landing on a shared or
          QR link finds themselves at a glance among the room names, in the
          museum color so it never reads as one of them; it walks with the
          avatar, above every service badge (`AVATAR_LABEL_Z_RANGE`). */}
      {label && (
        <MapLabel
          position={[0, AVATAR_FACE_HEIGHT + AVATAR_LABEL_GAP, 0]}
          className="text-[light-dark(var(--mantine-color-museum-8),var(--mantine-color-museum-4))]"
          zIndexRange={AVATAR_LABEL_Z_RANGE}
          priority="fixed"
        >
          {label}
        </MapLabel>
      )}
    </group>
  )
}

/** Metres: the ring at the avatar's feet, at the distance it is drawn true to size. */
const HERE_RING = { inner: 0.55, outer: 0.78, trueSizeAt: 12 }

/**
 * A disc and ring in the museum color on the floor under the avatar: the
 * "you are here" of the map, drawn over walls and markers and never smaller
 * on screen than it is from `trueSizeAt` metres, so the visitor finds
 * themselves in an overview of the whole route too, where the avatar alone
 * is a few pixels. Fainter under a guessed start (the ghost).
 */
function HereRing({ ghost }: { ghost: boolean }) {
  const ring = useRef<Group>(null)
  const color = useMantineTheme().colors.museum?.[6] ?? '#228be6'
  const at = useMemo(() => new Vector3(), [])
  useFrame(({ camera }) => {
    const node = ring.current
    if (!node) return
    const distance = camera.position.distanceTo(node.getWorldPosition(at))
    node.scale.setScalar(Math.max(1, distance / HERE_RING.trueSizeAt))
  })
  const opacity = ghost ? 0.45 : 0.95
  return (
    <group ref={ring} position={[0, 0.02, 0]} rotation={[-Math.PI / 2, 0, 0]}>
      <mesh renderOrder={999}>
        <circleGeometry args={[HERE_RING.inner, 40]} />
        <meshBasicMaterial
          color={color}
          transparent
          opacity={opacity * 0.25}
          depthTest={false}
          depthWrite={false}
        />
      </mesh>
      <mesh renderOrder={999}>
        <ringGeometry args={[HERE_RING.inner, HERE_RING.outer, 40]} />
        <meshBasicMaterial
          color={color}
          transparent
          opacity={opacity}
          depthTest={false}
          depthWrite={false}
        />
      </mesh>
    </group>
  )
}

/**
 * Moves the camera to show the visitor's journey whenever the route changes:
 * entering the museum or a tour, confirming a position, choosing another
 * destination, advancing a stop. The start, the route and the destination
 * are framed together inside the part of the canvas the header and the
 * controls leave free (`journeyView`), so the visitor sees at once where
 * they are, where they are going and the way between. With only one end
 * (a position and no destination, or a destination and no start) that end
 * is centred from `MIN_VIEW_DISTANCE`. Nothing to show leaves the camera on
 * the whole museum, as `MapViewer` framed it.
 *
 * Only a new route moves the camera, never a GPS step of the live position
 * (the route object is memoized on the pin and the destination), so it never
 * fights the visitor's own panning; a resized canvas reframes the same route
 * only until the visitor moves the camera. The compass direction is kept, so the
 * map does not spin; reduced motion makes the move a cut.
 */
function FrameJourney({
  route,
  overlays,
  framing,
  floors,
  levelId,
  rooms,
}: {
  route: { start: Vec3 | null; end: Vec3 | null; path: Vec3[] | null }
  overlays?: MapOverlays
  framing: JourneyFraming
  /** The map's floors and the one shown, on a multi-floor map. */
  floors?: readonly Floor[]
  levelId?: string | null
  rooms?: readonly Room[]
}) {
  const controls = useThree((state) => state.controls) as CameraControlsImpl | null
  const camera = useThree((state) => state.camera) as PerspectiveCamera
  const canvas = useThree((state) => state.gl.domElement)
  const { width, height } = useThree((state) => state.size)
  // Whether the visitor moved the camera since the journey was framed
  // (camera-controls' `controlstart` fires on their input only).
  const touched = useRef(false)
  const framed = useRef<{
    route: typeof route
    framing: JourneyFraming
    levelId: string | null | undefined
  } | null>(null)
  useEffect(() => {
    if (!controls) return
    const touch = () => {
      touched.current = true
    }
    controls.addEventListener('controlstart', touch)
    return () => controls.removeEventListener('controlstart', touch)
  }, [controls])
  useEffect(() => {
    if (!controls) return
    // A new route is always framed. A resized canvas (the strip below
    // growing or shrinking, a phone turned) frames it again only while the
    // visitor has not moved the camera: the vertical field of view is fixed,
    // so a taller canvas sees less to the sides and would cut the journey.
    // Showing another floor (the floor switch) frames that floor, and
    // showing the start's floor again frames the journey as usual.
    const same =
      framed.current?.route === route &&
      framed.current.framing === framing &&
      framed.current.levelId === levelId
    if (same && touched.current) return
    const focus = shownFloorFocus(route, floors ?? [], levelId ?? null, rooms)
    const frameJourney = () => {
      const ends = [route.start, route.end].filter((point): point is Vec3 => Boolean(point))
      let points = route.path && route.path.length > 1 ? route.path : ends
      let minDistance = MIN_VIEW_DISTANCE
      // Read now, not through a hook whose first value is a default: the very
      // first framing must already respect the setting.
      const smooth = !window.matchMedia('(prefers-reduced-motion: reduce)').matches
      // Another floor (the floor switch): the journey's stretch and
      // destination there, or the whole floor (`shownFloorFocus`).
      if (focus) {
        points = focus
      } else if (framing.mode === 'start' && route.start) {
        // The start framing: the avatar and its room, with the route's first
        // metres to show which way it leaves.
        points = [route.start, ...pathHead(route.path ?? [], START_ROUTE_METRES)]
        minDistance = START_VIEW_DISTANCE
      }
      const bounds = canvas.getBoundingClientRect()
      const insets = overlayInsets(bounds, {
        top: overlays?.top?.()?.getBoundingClientRect(),
        bottom: overlays?.bottom?.current?.getBoundingClientRect(),
        left: overlays?.left?.()?.getBoundingClientRect(),
        right: overlays?.right?.()?.getBoundingClientRect(),
      })
      const side = Math.min(LABEL_GUTTER.side, width * LABEL_GUTTER.sideShare)
      const view = journeyView({
        points,
        fov: camera.fov ?? 50,
        width,
        height,
        insets: {
          top: insets.top + LABEL_GUTTER.top,
          bottom: insets.bottom,
          left: insets.left + side,
          right: insets.right + side,
        },
        azimuth: controls?.azimuthAngle ?? 0,
        polar: VIEW_POLAR,
        margin: JOURNEY_MARGIN,
        minDistance,
      })
      if (!view) return
      void controls?.setLookAt(...view.position, ...view.target, smooth)
    }
    const resized = same
    const frame = () => {
      framed.current = { route, framing, levelId }
      touched.current = false
      frameJourney()
    }
    // A resize comes as a burst of size updates (the strip opening or
    // folding): reframe once it settles, not on every step.
    if (!resized) return frame()
    const settle = window.setTimeout(frame, RESIZE_SETTLE_MS)
    return () => window.clearTimeout(settle)
  }, [controls, camera, canvas, route, overlays, framing, width, height, floors, levelId, rooms])
  return null
}

/** What `FrameJourney` frames: the visitor's start (how navigation opens) or the whole route. */
export type JourneyFraming = { mode: 'start' | 'route'; nonce: number }

/** The route's first `metres` (in plan), for the start framing. */
function pathHead(points: Vec3[], metres: number): Vec3[] {
  const head: Vec3[] = []
  let left = metres
  for (let index = 0; index < points.length; index++) {
    const point = points[index]
    if (!point) continue
    head.push(point)
    const next = points[index + 1]
    if (!next) break
    const length = Math.hypot(next[0] - point[0], next[2] - point[2])
    if (length >= left) {
      const t = left / length
      head.push([
        point[0] + (next[0] - point[0]) * t,
        point[1] + (next[1] - point[1]) * t,
        point[2] + (next[2] - point[2]) * t,
      ])
      break
    }
    left -= length
  }
  return head
}

/**
 * While the 3D map is on screen (not paused under the plan), it is the map
 * whose turn the GPS simulator's stick follows (`showMapAzimuth`).
 */
function ReportCameraAzimuth({ paused }: { paused: boolean }) {
  const controls = useThree((state) => state.controls) as CameraControlsImpl | null
  useEffect(
    () => (controls && !paused ? showMapAzimuth(() => controls.azimuthAngle) : undefined),
    [controls, paused],
  )
  return null
}

/**
 * The UI drawn over the map's top and bottom edges (the navigation header,
 * the controls' bottom row), handed in by the page that lays it out.
 */
export type MapOverlays = {
  /** The lowest UI along the top edge (the header, or a row of controls under it). */
  top?: () => Element | null
  /** The controls row: the journey stays above its bottom edge. */
  bottom?: RefObject<HTMLElement | null>
  /** The services column standing in that row, over the left side. */
  left?: () => Element | null
  /** The panel docked on the right (desktop), when one is open. */
  right?: () => Element | null
}

/**
 * The destination flag with its lowest point on the floor: the model's
 * origin is not at its base, so drawn as is its pole sank into the floor.
 */
function DestinationFlag() {
  const { scene } = useGLTF('/models/flag.glb')
  const model = useMemo(() => scene.clone(), [scene])
  const lift = useMemo(() => -new Box3().setFromObject(model).min.y, [model])
  return (
    <group scale={DESTINATION_FLAG_SCALE}>
      <primitive object={model} position-y={lift} />
    </group>
  )
}

/**
 * Cuts the first `clearance` metres (in plan) off a route, so the line starts
 * at the avatar's edge. A route shorter than that is kept as it is.
 */
function trimPathStart(points: Vec3[], clearance: number): Vec3[] {
  let left = clearance
  for (let index = 1; index < points.length; index++) {
    const a = points[index - 1]
    const b = points[index]
    if (!a || !b) continue
    const [ax, ay, az] = a
    const [bx, by, bz] = b
    const length = Math.hypot(bx - ax, bz - az)
    if (length > left) {
      const t = left / length
      const cut: Vec3 = [ax + (bx - ax) * t, ay + (by - ay) * t, az + (bz - az) * t]
      return [cut, ...points.slice(index)]
    }
    left -= length
  }
  return points
}

/** Pascal uses WebGPURenderer; Drei's WebGL LineMaterial cannot render here. */
const PathLine = extend(Line2)
const PathGeometry = extend(LineGeometry)
const PathMaterial = extend(Line2NodeMaterial)

/**
 * The route line. A `preview` (from a guessed entrance, before the visitor
 * says where they are) is dashed, as a planned rather than a followed route.
 */
function NavigationPath({
  points,
  preview,
}: {
  points: [number, number, number][]
  preview: boolean
}) {
  const line = useRef<Line2>(null)
  const geometry = useRef<LineGeometry>(null)
  const invalidate = useThree((state) => state.invalidate)

  useLayoutEffect(() => {
    // A URL-only destination change keeps this geometry mounted. Update its
    // vertices explicitly: onUpdate alone doesn't react to a changed callback.
    // Show guidance at 80% of the avatar's displayed height, near its face.
    geometry.current?.setPositions(points.flatMap(([x, y, z]) => [x, y + AVATAR_FACE_HEIGHT, z]))
    // Dashes are laid out along the line's own distances.
    if (preview) line.current?.computeLineDistances()
    invalidate()
  }, [points, preview, invalidate])

  return (
    <PathLine ref={line} name="museum-navigation-path" renderOrder={1000}>
      <PathGeometry ref={geometry} />
      {/* Keyed on `preview`: a node material builds its shader once, so
          switching dashes on or off takes a new material. Dashes in metres. */}
      <PathMaterial
        key={preview ? 'preview' : 'route'}
        color="#228be6"
        linewidth={5}
        depthTest={false}
        depthWrite={false}
        dashed={preview}
        dashSize={0.6}
        gapSize={0.4}
      />
    </PathLine>
  )
}

/**
 * Pascal emits item clicks for every selectable node; the shared ID helper
 * filters these to museum objects, leaving walls and map geometry untouched.
 */
function useObjectClicks(onObjectClick?: (id: string) => void) {
  useEffect(() => {
    const select = ({ node, stopPropagation }: ItemEvent) => {
      const id = museumObjectId(node)
      if (id) {
        stopPropagation()
        onObjectClick?.(id)
      }
    }
    emitter.on('item:click', select)
    return () => {
      emitter.off('item:click', select)
    }
  }, [onObjectClick])
}
