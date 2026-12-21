'use client'

import type { NamedEntrance } from '@/features/museums/hooks/use-named-entrances'
import { sceneRegistry, useScene } from '@pascal-app/core'
import { Html } from '@react-three/drei'
import { LogIn } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Box3, Vector3 } from 'three'
import { levelOf } from '@/features/map/lib/levels'

/**
 * drei `Html`'s z-index range for the pins: above every map label (rooms up
 * to 10, markers 20, the avatar's "You" 26) and still under the navigation's
 * controls layer (z-30 in `TourNavigation`).
 */
const PIN_Z_RANGE: [number, number] = [29, 27]

/**
 * An entrance pin on the landing map: a pill like Mantine's `Button` (sm,
 * radius xl), white with the museum colour's text, filled in the museum
 * colour for the guessed entrance, the screen's one filled control. 44px
 * tall: a touch target. It rises a little under a pointer that can hover.
 */
const ENTRANCE_PIN = [
  'inline-flex min-h-11 cursor-pointer items-center gap-2 border-0 pr-[18px] pl-3.5 whitespace-nowrap',
  'rounded-(--mantine-radius-xl) bg-(--mantine-color-white) text-(--mantine-color-museum-8) shadow-(--mantine-shadow-lg)',
  'font-(family-name:--mantine-font-family) text-(length:--mantine-font-size-sm) leading-none font-semibold',
  'data-guessed:bg-(--mantine-color-museum-8) data-guessed:text-(--mantine-color-white)',
  'focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-(--mantine-color-museum-filled)',
  'transition-transform duration-160 ease-[cubic-bezier(0.16,1,0.3,1)] hover:-translate-y-0.5',
].join(' ')

/** Metres above an entrance's floor where its pin stands (about a door's height). */
const PIN_HEIGHT = 2

/**
 * The Pascal level a node stands on: its ordinal (`level`, 0 the ground
 * floor) and the name the map gives it, if any.
 */
function floorOf(nodes: Readonly<Record<string, unknown>>, id: string) {
  const levelId = levelOf(nodes, id)
  const level = levelId
    ? (nodes[levelId] as { level?: number; name?: string } | undefined)
    : undefined
  return { ordinal: level?.level ?? 0, name: level?.name || null }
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
  const floored = entrances.map((entrance) => {
    const { ordinal, name } = floorOf(nodes, entrance.id)
    return { ...entrance, floor: ordinal, floorName: name }
  })
  const pinnedFloor =
    floored.find((entrance) => entrance.id === guessedId)?.floor ??
    Math.min(...floored.map((entrance) => entrance.floor))
  const others: OtherFloorEntrance[] = floored
    .filter((entrance) => entrance.floor !== pinnedFloor)
    .map(({ id, name, floor, floorName }) => ({
      id,
      name,
      floor,
      floorName,
      above: floor > pinnedFloor,
    }))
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
 * (`ENTRANCE_PIN`), not Mantine's `Button`: drei renders `Html` in a React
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
  const { pinned } = useMemo(
    () => entranceFloors(nodes, entrances, guessedId),
    [nodes, entrances, guessedId],
  )
  // One reading per tick, of the pinned entrances only, kept as the pins
  // themselves; the centimetre key skips re-renders while nothing moves.
  const [pins, setPins] = useState<Pin[]>([])
  useEffect(() => {
    let key: string | null = null
    const measure = () => {
      const next = pinned.flatMap((entrance) => {
        const object = sceneRegistry.nodes.get(entrance.id)
        if (!object) return []
        const box = new Box3().setFromObject(object)
        const centre = box.getCenter(new Vector3())
        return [{ ...entrance, position: [centre.x, box.min.y, centre.z] as const }]
      })
      const nextKey = next
        .map((pin) => [pin.id, ...pin.position.map((value) => value.toFixed(2))].join(':'))
        .join()
      if (nextKey !== key) {
        key = nextKey
        setPins(next)
      }
    }
    measure()
    const timer = setInterval(measure, 250)
    return () => clearInterval(timer)
  }, [pinned])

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
          className={ENTRANCE_PIN}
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

type Pin = NamedEntrance & {
  floor: number
  floorName: string | null
  position: readonly [number, number, number]
}

/** An entrance on another floor than the pinned one, for `FloorEntrances`. */
export type OtherFloorEntrance = {
  id: string
  name: string
  /** Its Pascal level: 0 the ground floor, negative below it. */
  floor: number
  /** The map's name for that floor, if it gives one. */
  floorName: string | null
  /** Above the pinned floor (else below). */
  above: boolean
}
