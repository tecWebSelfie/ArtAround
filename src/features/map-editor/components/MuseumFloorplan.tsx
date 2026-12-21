'use client'

import { GHOST_OPACITY } from '@/features/tour-navigation/components/Avatar'
import { isDoorNode, isDoorOpen } from '@/features/tour-navigation/lib/doors'
import { planAzimuth } from '@/features/tour-navigation/lib/journey-view'
import { showMapAzimuth } from '@/features/map/lib/map-azimuth'
import { keepPlanInView } from '@/features/map-editor/lib/plan-in-view'
import { groundLevelId } from '@/features/map-editor/museum-plugin/marker-hierarchy'
import { levelOf } from '@/features/map/lib/levels'
import { museumObjectId } from '@/features/tour-navigation/lib/tour-navigation'
import { DEFAULT_PRIMARY } from '@/theme'
import { Box, Loader, useMantineTheme } from '@mantine/core'
import { type AnyNode, useScene } from '@pascal-app/core'
import { DoorClosed, Flag, PersonStanding, type LucideIcon } from 'lucide-react'
import type { Vec3 } from 'navcat'
import { lazy, Suspense, useEffect, useId, useLayoutEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'

/**
 * Pascal's own read-only floor plan (`FloorplanPreview` from
 * `@pascal-app/viewer/ui`, the 2D half of the editor's `ViewerStage`, which
 * re-exports it from there): the museum as the
 * live scene draws it (walls, rooms, services, entrances, exits, each through
 * its `floorplan()`), with pan and zoom (drag, pinch, wheel). The 3D map stays
 * mounted underneath, hidden and paused, because routes and directions are
 * computed on its meshes, as `ViewerStage` itself keeps it. Loaded on the
 * first switch only. Imported from the viewer's UI entry, not the editor's
 * barrel, so opening the plan no longer downloads the whole editor.
 *
 * `FloorplanPreview` refits its view whenever its scene changes, and has no
 * slot for extra content. So the plan reads the scene store unchanged (it
 * changes only when a map loads), and what is the visitor's own, the works'
 * photos, the route ahead and the visitor, is drawn by `PlanLayer` as plain
 * SVG at the end of the plan's scene group, like Pascal's editor draws its
 * own transient layers: it pans, zooms and rotates with the plan, and walking
 * never resets the visitor's view.
 */
const FloorplanPreview = lazy(() =>
  import('@pascal-app/viewer/ui').then((module) => ({ default: module.FloorplanPreview })),
)

/** The map's view (see `useGuidanceSettings`): the 3D model or the floor plan. */
export type MapView = '3d' | '2d'

type Work = { id: string; x: number; z: number; src: string }
/** A closed door's doorway on the plan, from `a` to `b` across a wall `thickness` thick. */
type ClosedDoor = { id: string; a: [number, number]; b: [number, number]; thickness: number }

export function MuseumFloorplan({
  position,
  path,
  estimated = false,
  catalog,
  roots,
  levelId: shownLevelId,
}: {
  /**
   * The floor the plan shows (the floor switch's choice, `useShownFloor`);
   * the ground floor when absent. Only its works and closed doors are drawn:
   * the visitor's position and route are filtered by the caller.
   */
  levelId?: string | null
  /** The tour's works: their photos become the round pictures. */
  catalog: readonly { id: string; thumbnail?: string | null }[]
  /** Where the avatar stands: the live position, else the route's start. */
  position: Vec3 | null
  /**
   * The route still ahead on the floor shown: one polyline per stretch, as a
   * route may leave the floor and come back (`pathOnFloor`).
   */
  path: Vec3[][]
  /**
   * The start is a guess (an entrance previewing the route), not the
   * visitor's confirmed position: drawn faded and dashed, as on the 3D map.
   */
  estimated?: boolean
  /**
   * The museum map's root ids: the plan waits until the shared scene store
   * holds this map (`MapViewer` loads it), not the museum seen before.
   */
  roots: readonly string[]
}) {
  // The museum's primary (blue, or the museum's own in museum mode).
  const color = useMantineTheme().colors.museum?.[6] ?? DEFAULT_PRIMARY[6]
  const nodes = useScene((state) => state.nodes) as Record<string, AnyNode>
  const loaded = useScene((state) => state.rootNodeIds.some((id) => roots.includes(id)))
  // Else the level the works are on (Pascal would show the lowest one, a basement).
  const levelId = shownLevelId ?? groundLevelId(nodes)
  const works = useWorks(nodes, catalog, levelId)
  const closedDoors = useClosedDoors(nodes, levelId)
  // State, not a ref: when the map is already loaded the frame and the layer
  // mount in one commit, and the layer's layout effect runs before a ref
  // would be attached; a callback ref re-runs it once the frame exists.
  const [frame, setFrame] = useState<HTMLDivElement | null>(null)
  // A mouse drag never carries the plan off the map (`keepPlanInView`).
  useEffect(() => (frame ? keepPlanInView(frame) : undefined), [frame])
  const loader = (
    <Box className="grid size-full place-items-center">
      <Loader size="sm" />
    </Box>
  )
  return (
    // Its own zoom buttons (no prop turns them off; their inline display
    // needs !important) would sit under the map's control dock: hidden, as
    // pinch and wheel zoom remain. The dock is found by its inline bottom
    // offset and its button children, not by a button's aria-label, which
    // Pascal translates (Lingui) and so changes with the language. The compass and
    // Pascal's floor picker are off too: the floor shown is the navigation's
    // own (`FloorSwitch`), shared with the 3D map.
    <Box
      ref={setFrame}
      pos="absolute"
      inset={0}
      bg="var(--mantine-color-body)"
      className="[&_div[style*='_right:_16px'][style*='_bottom:_16px']:has(>button)]:hidden!"
    >
      {loaded ? (
        <Suspense fallback={loader}>
          <FloorplanPreview
            className="size-full"
            levelId={levelId}
            showCompass={false}
            showLevelSelector={false}
          />
          <PlanLayer
            frame={frame}
            works={works}
            closedDoors={closedDoors}
            position={position}
            path={path}
            estimated={estimated}
            color={color}
          />
        </Suspense>
      ) : (
        loader
      )}
    </Box>
  )
}

/** Every placed work with its photo: the catalog's, else its asset's own (the standee's). */
function useWorks(
  nodes: Record<string, AnyNode>,
  catalog: readonly { id: string; thumbnail?: string | null }[],
  levelId: string | null,
): Work[] {
  return useMemo(() => {
    const photos = new Map(catalog.map((object) => [object.id, object.thumbnail]))
    return Object.values(nodes).flatMap((node) => {
      const objectId = museumObjectId(node)
      if (!objectId) return []
      // Only the floor shown (a map without levels shows every work).
      if (levelId && levelOf(nodes, node.id) !== levelId) return []
      const item = node as { position?: Vec3; asset?: { thumbnail?: string } }
      const src = photos.get(objectId) ?? item.asset?.thumbnail
      if (!src || !item.position) return []
      return [{ id: node.id, x: item.position[0], z: item.position[2], src }]
    })
  }, [nodes, catalog, levelId])
}

/**
 * The closed doors (src/features/tour-navigation/lib/doors.ts). Pascal's plan draws every door
 * with its symbol open at 90°, whatever its state, so a closed door gets the
 * plan's own mark here: its doorway filled like the wall around it, and a
 * closed-door sign, as the 3D map draws it shut and routes go around it.
 */
function useClosedDoors(nodes: Record<string, AnyNode>, levelId: string | null): ClosedDoor[] {
  return useMemo(() => {
    return Object.values(nodes).flatMap((node) => {
      if (!isDoorNode(node) || isDoorOpen(node)) return []
      const wall = node.wallId ? nodes[node.wallId] : undefined
      // Only the level the plan shows.
      if (wall?.type !== 'wall' || wall.parentId !== levelId) return []
      const [[x1, z1], [x2, z2]] = [wall.start, wall.end]
      const length = Math.hypot(x2 - x1, z2 - z1)
      if (length < 1e-6) return []
      // `position[0]` runs along the wall from its start (Pascal's door plan).
      const at = (along: number): [number, number] => [
        x1 + ((x2 - x1) * along) / length,
        z1 + ((z2 - z1) * along) / length,
      ]
      const along = node.position[0]
      return [
        {
          id: node.id,
          a: at(along - node.width / 2),
          b: at(along + node.width / 2),
          thickness: wall.thickness ?? 0.1,
        },
      ]
    })
  }, [nodes, levelId])
}

/** Plan sizes in metres: a work's picture, the visitor's and the flag's discs. */
const WORK_RADIUS = 0.65
const VISITOR_RADIUS = 0.75
const FLAG_RADIUS = 0.5
const CLOSED_DOOR_RADIUS = 0.45
/** The plan's wall fill (Pascal's floor plan), for a closed doorway. */
const WALL_COLOR = '#3d4652'

/**
 * The visitor's own layer of the plan, portaled into a `<g>` kept as the last
 * child of `FloorplanPreview`'s scene group (its rotation applies, and the
 * layer draws over the plan). A MutationObserver attaches it once the plan's
 * SVG appears (possibly after this layer's first commit, e.g. once the plan
 * has measured itself), again when the plan rebuilds it, and keeps it last,
 * so a group Pascal adds later never ends up over the layer. While shown,
 * the plan is the map the GPS simulator's stick follows: its turn is read
 * from the layer's screen matrix when the stick moves (`showMapAzimuth`).
 */
function PlanLayer({
  frame,
  works,
  closedDoors,
  position,
  path,
  estimated,
  color,
}: {
  frame: HTMLDivElement | null
  works: Work[]
  closedDoors: ClosedDoor[]
  position: Vec3 | null
  path: Vec3[][]
  estimated: boolean
  color: string
}) {
  const [layer] = useState(() => document.createElementNS('http://www.w3.org/2000/svg', 'g'))
  useLayoutEffect(() => {
    const root = frame
    if (!root) return
    // The frame is watched for good (the plan may rebuild its SVG or scene
    // group, e.g. when the level changes), ignoring mutations inside the
    // layer itself, which changes on every step the visitor takes.
    const attach = (records: MutationRecord[] = []) => {
      if (records.length && records.every((record) => layer.contains(record.target))) return
      const scene = root.querySelector('svg[data-floorplan-preview] > g')
      // A no-op once in place, so the observer's own mutation doesn't loop.
      if (scene && scene.lastChild !== layer) scene.appendChild(layer)
    }
    attach()
    const observer = new MutationObserver(attach)
    observer.observe(root, { childList: true, subtree: true })
    // The layer draws world x/z inside the plan's turned group, so its screen
    // matrix is how the plan is turned (none before it is laid out, or in jsdom).
    const hideAzimuth = showMapAzimuth(() => {
      const matrix = layer.getCTM?.()
      return matrix ? planAzimuth(matrix) : 0
    })
    return () => {
      observer.disconnect()
      hideAzimuth()
      layer.remove()
    }
  }, [frame, layer])
  // One circular clip for every picture (object bounding box units).
  const clip = `plan-photo-${useId().replace(/:/g, '')}`
  // The flag where the last stretch shown ends.
  const end = path.at(-1)?.at(-1)
  return createPortal(
    <g pointerEvents="none">
      <defs>
        <clipPath id={clip} clipPathUnits="objectBoundingBox">
          <circle cx={0.5} cy={0.5} r={0.5} />
        </clipPath>
      </defs>
      {closedDoors.map(({ id, a, b, thickness }) => (
        <g key={id}>
          <line
            x1={a[0]}
            y1={a[1]}
            x2={b[0]}
            y2={b[1]}
            stroke={WALL_COLOR}
            strokeWidth={thickness}
          />
          <Disc
            Icon={DoorClosed}
            x={(a[0] + b[0]) / 2}
            z={(a[1] + b[1]) / 2}
            r={CLOSED_DOOR_RADIUS}
            color={WALL_COLOR}
          />
        </g>
      ))}
      {works.map((work) => (
        <g key={work.id}>
          <circle cx={work.x} cy={work.z} r={WORK_RADIUS} fill="#ffffff" />
          <image
            href={work.src}
            x={work.x - WORK_RADIUS}
            y={work.z - WORK_RADIUS}
            width={WORK_RADIUS * 2}
            height={WORK_RADIUS * 2}
            preserveAspectRatio="xMidYMid slice"
            clipPath={`url(#${clip})`}
          />
          <circle
            cx={work.x}
            cy={work.z}
            r={WORK_RADIUS}
            fill="none"
            stroke={color}
            strokeWidth={WORK_RADIUS * 0.14}
          />
        </g>
      ))}
      {end && (
        <>
          {path.map((stretch, index) => (
            <polyline
              // Stretches keep their order along the route.
              key={index}
              points={stretch.map(([x, , z]) => `${x},${z}`).join(' ')}
              fill="none"
              stroke={color}
              strokeWidth={5}
              vectorEffect="non-scaling-stroke"
              // A preview from a guessed start: dashed (screen pixels, as the
              // stroke does not scale).
              strokeDasharray={estimated ? '10 9' : undefined}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          ))}
          <Disc Icon={Flag} x={end[0]} z={end[2]} r={FLAG_RADIUS} color={color} />
        </>
      )}
      {position && (
        <Disc
          opacity={estimated ? GHOST_OPACITY : 1}
          Icon={PersonStanding}
          x={position[0]}
          z={position[2]}
          r={VISITOR_RADIUS}
          color={color}
        />
      )}
    </g>,
    layer,
  )
}

/** A disc of `color` with a white ring and a white icon, as the markers' plan symbols. */
function Disc({
  Icon,
  x,
  z,
  r,
  color,
  opacity = 1,
}: {
  Icon: LucideIcon
  x: number
  z: number
  r: number
  color: string
  opacity?: number
}) {
  const size = r * 1.15
  return (
    <g opacity={opacity}>
      <circle cx={x} cy={z} r={r} fill={color} stroke="#ffffff" strokeWidth={r * 0.18} />
      <Icon
        x={x - size / 2}
        y={z - size / 2}
        width={size}
        height={size}
        color="#ffffff"
        strokeWidth={2.5}
      />
    </g>
  )
}
