'use client'

import type { NamedEntrance } from '@/features/museums/hooks/use-named-entrances'
import { sceneRegistry, useScene } from '@pascal-app/core'
import { Html } from '@react-three/drei'
import { LogIn } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Box3, Vector3 } from 'three'
import classes from './navigation-desktop.module.css'

/**
 * drei `Html`'s z-index range for the pins: above every map label (rooms up
 * to 10, markers 20, the avatar's "You" 26) and still under the navigation's
 * controls layer (z-30 in `TourNavigation`).
 */
const PIN_Z_RANGE: [number, number] = [29, 27]

/** Metres above an entrance's floor where its pin stands (about a door's height). */
const PIN_HEIGHT = 2

/** What `levelOf` reads of a Pascal scene node. */
type SceneNode = { type?: string; parentId?: string | null; level?: number }

/** The Pascal level a node stands on (its `level`, 0 the ground floor). */
function levelOf(nodes: Readonly<Record<string, unknown>>, id: string) {
  let node = nodes[id] as SceneNode | undefined
  while (node && node.type !== 'level')
    node = node.parentId ? (nodes[node.parentId] as SceneNode | undefined) : undefined
  return node?.level ?? 0
}

/**
 * The landing's floors: each entrance's floor (its Pascal level, read from
 * the map's nodes, so known before any mesh is built or lifted into place),
 * the floor that gets pins (the guessed entrance's, else the lowest), and the
 * entrances on the other floors, which the page offers at the map's edge
 * (`FloorEntrances`). Shared by the pins, inside the 3D canvas (Pascal's
 * scene store), and the page, outside it (the stored map: the scene store
 * fills only once the viewer has loaded, which software WebGL may never do),
 * so both read one answer.
 */
export function entranceFloors(
  nodes: Readonly<Record<string, unknown>>,
  entrances: NamedEntrance[],
  guessedId?: string | null,
) {
  const floored = entrances.map((entrance) => ({
    ...entrance,
    floor: levelOf(nodes, entrance.id),
  }))
  const pinnedFloor =
    floored.find((entrance) => entrance.id === guessedId)?.floor ??
    Math.min(...floored.map((entrance) => entrance.floor))
  const others: OtherFloorEntrance[] = floored
    .filter((entrance) => entrance.floor !== pinnedFloor)
    .map(({ id, name, floor }) => ({ id, name, floor, above: floor > pinnedFloor }))
  return { pinned: floored.filter((entrance) => entrance.floor === pinnedFloor), others }
}

/**
 * "Where are you starting from?" answered on the map (live Impeccable
 * session, 2026-12): while the visitor hasn't said where they are, every
 * placed entrance is a button standing on the map at its door, so the
 * visitor recognises their entrance where it is instead of reading a list.
 * The entrance the map guessed (its ghost avatar stands there) is the
 * screen's one filled control, "Start from …"; the others are white.
 *
 * Buttons, not halo text: they are controls, the one exception to the
 * Halo-Not-Box Rule (DESIGN.md). Plain buttons styled with Mantine's tokens
 * (`.entrancePin`), not Mantine's `Button`: drei renders `Html` in a React
 * root of its own, outside the MantineProvider, where Mantine components
 * throw.
 *
 * On a map with entrances on more than one floor, only the floor in front of
 * the visitor (the guessed entrance's, else the ground floor) has pins: an
 * entrance one storey up would stand over another room and pass for one in
 * front of the visitor. The page shows the others at the map's edge with
 * their floor (`entranceFloors`, `FloorEntrances`), so a visitor who came
 * in upstairs can still pick theirs.
 */
export function EntrancePins({
  entrances,
  guessedId,
  onPick,
}: {
  entrances: NamedEntrance[]
  guessedId?: string | null
  onPick: (id: string) => void
}) {
  const { t } = useTranslation('tour-navigation')
  // Re-read the scene when it changes, and whenever an entrance's mesh
  // appears or moves: Pascal builds the meshes after the nodes and lifts
  // each floor into place afterwards. A timer, not `useFrame`: the viewer
  // draws frames on its own schedule, which can leave the pins waiting.
  const nodes = useScene((state) => state.nodes)
  const { pinned } = entranceFloors(nodes, entrances, guessedId)
  const [built, setBuilt] = useState('')
  useEffect(() => {
    const measure = () =>
      entrances
        .map((entrance) => {
          const object = sceneRegistry.nodes.get(entrance.id)
          if (!object) return '-'
          const { min, max } = new Box3().setFromObject(object)
          return [min.y, (min.x + max.x) / 2, (min.z + max.z) / 2].map(Math.round).join(':')
        })
        .join()
    // An unchanged reading is the same string: no re-render.
    const timer = setInterval(() => setBuilt(measure()), 250)
    return () => clearInterval(timer)
  }, [entrances])
  const pinnedKey = pinned.map((entrance) => entrance.id).join()
  const pins = useMemo(
    () =>
      pinned.flatMap((entrance) => {
        const object = sceneRegistry.nodes.get(entrance.id)
        if (!object) return []
        const box = new Box3().setFromObject(object)
        const centre = box.getCenter(new Vector3())
        return [{ ...entrance, position: [centre.x, box.min.y, centre.z] as const }]
      }),
    // `pinnedKey` stands for `pinned`; `nodes` and `built` only invalidate:
    // the registry holds the live meshes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [pinnedKey, nodes, built],
  )

  return pins.map((pin) => {
    const guessed = pin.id === guessedId
    const name = guessed ? t('Start from {{entrance}}', { entrance: pin.name }) : pin.name
    return (
      <Html
        key={pin.id}
        position={[pin.position[0], pin.position[1] + PIN_HEIGHT, pin.position[2]]}
        zIndexRange={PIN_Z_RANGE}
        // Centred above its door: the pin's tip (the button's bottom) on the point.
        style={{ transform: 'translate(-50%, -100%)' }}
      >
        <button
          type="button"
          className={classes.entrancePin}
          data-guessed={guessed || undefined}
          onClick={() => onPick(pin.id)}
        >
          <LogIn size={16} aria-hidden />
          {name}
        </button>
      </Html>
    )
  })
}

/** An entrance on another floor than the pinned one, for `FloorEntrances`. */
export type OtherFloorEntrance = {
  id: string
  name: string
  /** Its Pascal level: 0 the ground floor, negative below it. */
  floor: number
  /** Above the pinned floor (else below). */
  above: boolean
}
