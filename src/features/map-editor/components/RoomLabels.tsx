'use client'

import { polygonInteriorPoint, sceneRegistry, useScene } from '@pascal-app/core'
import { Html } from '@react-three/drei'
import { useFrame, useThree } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import { Vector3 } from 'three'
import { levelOf, onLevel } from '@/features/map/lib/levels'

/**
 * Room names floating over the visitor's map, so the plan reads at a glance
 * ("East hall", "Room 6") as the directions name them.
 *
 * Pascal's editor has its own room pills (`RoomLabels` in
 * `@pascal-app/editor`), but they are bound to the editor's selection and
 * tool stores; this is the visitor's read-only version built from the same
 * parts: each named zone (Pascal's room) gets a label at the interior point
 * Pascal itself picks (`polygonInteriorPoint`), floating above its floor.
 *
 * The labels are DOM (`Html`), so they keep one readable size at any zoom,
 * never take pointer events (the map stays draggable through them) and sit
 * below the navigation overlay (`zIndexRange`), which must stay on top.
 */

/**
 * Metres above the room's floor: the name floats mid-air in the room, above
 * the visitors' heads and the artworks and below the top of the walls, as
 * map labels usually do, instead of lying on the floor among the objects.
 */
const LABEL_HEIGHT = 2.2

/**
 * The look of every DOM label floating over the visitor's map (room names,
 * the avatar's "You"): a cartographic halo, not a box. The letters alone,
 * ringed by the page color, read over any wall, floor or artwork while
 * covering only their own strokes (a solid pill hid what stood behind it).
 * Callers add the text color.
 */
const MAP_LABEL_CLASS =
  'block transition-opacity duration-200 text-sm leading-tight font-bold whitespace-nowrap select-none [text-shadow:0_0_1px_var(--mantine-color-body),0_0_2px_var(--mantine-color-body),0_0_3px_var(--mantine-color-body),0_0_4px_var(--mantine-color-body)]'

/**
 * drei `Html`'s z-index range for map labels: under the navigation's
 * controls layer (z-30 in `TourNavigation`), which must stay on top.
 */
const MAP_LABEL_Z_RANGE: [number, number] = [10, 0]

/**
 * The avatar's label: above every other marker (services and entrances reach
 * 20), so a nearby service's badge never hides where the visitor is; still
 * under the controls layer.
 */
export const AVATAR_LABEL_Z_RANGE: [number, number] = [26, 21]

/**
 * One label over the map at `position` (metres): text with the halo above,
 * in the color its caller gives (`className`). Room names, the avatar's
 * "You" and the destination's name all use it.
 */
export function MapLabel({
  position,
  className,
  children,
  zIndexRange = MAP_LABEL_Z_RANGE,
  priority = 'room',
}: {
  position: [number, number, number]
  className: string
  children: React.ReactNode
  /** drei's range, for a label that must stay above the markers (the avatar's). */
  zIndexRange?: [number, number]
  /** `fixed` labels (the avatar's, the destination's) are never hidden by `MapLabelDeclutter`. */
  priority?: 'fixed' | 'room'
}) {
  return (
    <Html center position={position} zIndexRange={zIndexRange} style={{ pointerEvents: 'none' }}>
      <span data-map-label={priority} className={`${MAP_LABEL_CLASS} ${className}`}>
        {children}
      </span>
    </Html>
  )
}

/**
 * The rooms' names; with `levelId`, only the rooms of that floor (the one the
 * map shows): DOM labels ignore Pascal's hidden levels and the slabs, so the
 * names of the other floors' rooms would float over it.
 */
export function RoomLabels({ levelId }: { levelId?: string | null }) {
  const nodes = useScene((state) => state.nodes)
  const labels = useMemo(
    () =>
      Object.values(nodes).flatMap((node) => {
        if (node.type !== 'zone' || !node.name?.trim() || node.polygon.length < 3) return []
        if (!onLevel(levelId)(levelOf(nodes, node.id))) return []
        const [x, z] = polygonInteriorPoint({ polygon: node.polygon })
        // The zone's own object carries its level's elevation (0 when not rendered yet).
        const floor = sceneRegistry.nodes.get(node.id)?.getWorldPosition(new Vector3()).y ?? 0
        return [{ id: node.id, name: node.name, position: [x, floor + LABEL_HEIGHT, z] as const }]
      }),
    [nodes, levelId],
  )

  return labels.map((label) => (
    // Text color on body: full contrast in both themes.
    <MapLabel
      key={label.id}
      position={[...label.position]}
      className="tracking-wide text-(--mantine-color-text)"
    >
      {label.name}
    </MapLabel>
  ))
}

/** How often (ms) `MapLabelDeclutter` checks the labels while the camera moves. */
const DECLUTTER_EVERY_MS = 120
/** Pixels of air a room name keeps from anything already shown. */
const DECLUTTER_PADDING = 4

/**
 * Keeps the map readable when zoomed out: a room name that would overlap an
 * avatar or destination label, a marker badge, or a room name already shown
 * fades out until there is room again. The simple label placement of map
 * libraries (first come, first placed; no clustering): fixed labels and
 * badges always stay, room names follow in a stable order, and a room name
 * already shown wins over one that is hidden, so labels don't flicker while
 * the camera moves.
 *
 * Labels opt in through `data-map-label` (`fixed`, `room`, or `marker` on a
 * badge).
 */
export function MapLabelDeclutter() {
  // Where drei's `Html` mounts labels: R3F's event target (the canvas'
  // wrapper), else the canvas' parent.
  const root = useThree(
    (state) =>
      (state.events.connected as HTMLElement | undefined) ?? state.gl.domElement.parentElement,
  )
  const camera = useThree((state) => state.camera)
  const last = useRef({ time: 0, matrix: '', count: 0 })
  useFrame(() => {
    if (!root) return
    const now = performance.now()
    if (now - last.current.time < DECLUTTER_EVERY_MS) return
    last.current.time = now
    const labels = [...root.querySelectorAll<HTMLElement>('[data-map-label]')]
    // Only when something moved: the camera, or labels coming and going.
    const matrix = camera.matrixWorld.elements.join()
    if (matrix === last.current.matrix && labels.length === last.current.count) return
    last.current.matrix = matrix
    last.current.count = labels.length
    const rank = (label: HTMLElement) => {
      const kind = label.dataset.mapLabel
      if (kind !== 'room') return 0
      return label.dataset.mapLabelHidden ? 2 : 1
    }
    const placed: DOMRect[] = []
    for (const label of labels.toSorted((a, b) => rank(a) - rank(b))) {
      const box = label.getBoundingClientRect()
      const free =
        label.dataset.mapLabel !== 'room' ||
        !placed.some(
          (other) =>
            box.left - DECLUTTER_PADDING < other.right &&
            box.right + DECLUTTER_PADDING > other.left &&
            box.top - DECLUTTER_PADDING < other.bottom &&
            box.bottom + DECLUTTER_PADDING > other.top,
        )
      if (free) placed.push(box)
      if (label.dataset.mapLabel !== 'room') continue
      if (free) delete label.dataset.mapLabelHidden
      else label.dataset.mapLabelHidden = 'true'
      label.style.opacity = free ? '' : '0'
    }
  })
  return null
}
