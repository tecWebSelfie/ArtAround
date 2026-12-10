'use client'

import type { NamedEntrance } from '@/hooks/use-named-entrances'
import { sceneRegistry, useScene } from '@pascal-app/core'
import { Html } from '@react-three/drei'
import { useFrame } from '@react-three/fiber'
import { LogIn } from 'lucide-react'
import { useMemo, useRef, useState } from 'react'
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

/** Elevations closer than this (metres) are one floor. */
const FLOOR_TOLERANCE = 1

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
 * throw. On a map with entrances on more than one
 * floor each pin names its floor, so an entrance one storey up can't pass
 * for the one in front of the visitor.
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
  // Re-read the scene when it changes, and once more when a missing
  // entrance's mesh appears: Pascal builds the meshes after the nodes.
  const nodes = useScene((state) => state.nodes)
  const [built, setBuilt] = useState(0)
  const pins = useMemo(() => {
    const placed = entrances.flatMap((entrance) => {
      const object = sceneRegistry.nodes.get(entrance.id)
      if (!object) return []
      const box = new Box3().setFromObject(object)
      const centre = box.getCenter(new Vector3())
      return [
        { ...entrance, floorY: box.min.y, position: [centre.x, box.min.y, centre.z] as const },
      ]
    })
    // The floors the entrances stand on, lowest first.
    const floors: number[] = []
    for (const y of placed.map((pin) => pin.floorY).sort((a, b) => a - b)) {
      if (!floors.some((floor) => Math.abs(floor - y) < FLOOR_TOLERANCE)) floors.push(y)
    }
    return placed.map((pin) => ({
      ...pin,
      floor:
        floors.length > 1
          ? floors.findIndex((floor) => Math.abs(floor - pin.floorY) < FLOOR_TOLERANCE)
          : null,
    }))
    // `nodes` and `built` only invalidate: the registry holds the live meshes.
  }, [entrances, nodes, built])
  const lastCheck = useRef(0)
  useFrame(({ clock }) => {
    if (pins.length >= entrances.length || clock.elapsedTime - lastCheck.current < 0.25) return
    lastCheck.current = clock.elapsedTime
    const ready = entrances.filter((entrance) => sceneRegistry.nodes.get(entrance.id)).length
    if (ready > pins.length) setBuilt((count) => count + 1)
  })

  const floorName = (floor: number) =>
    floor === 0 ? t('Ground floor') : t('Floor {{number}}', { number: floor })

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
          {pin.floor === null ? name : `${name} · ${floorName(pin.floor)}`}
        </button>
      </Html>
    )
  })
}
