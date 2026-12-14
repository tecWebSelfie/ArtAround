import type { Vec3 } from 'navcat'
import { levelElevations } from '../src/features/map/lib/levels'
import type { DemoLevel } from './demo-museum-data'
import { createPinacotecaMap } from './museum-maps/pinacoteca'

/**
 * The Pinacoteca the demo seeds (`scripts/museum-maps/pinacoteca.ts`), with
 * the world points its data refers to: a work carries a floor and a
 * level-local plan point, so its world point is its level's floor height plus
 * that point; the entrances are points on the ground floor.
 */
export function demoMuseumMap() {
  const pinacoteca = createPinacotecaMap()
  const elevations = levelElevations(pinacoteca.map.nodes)
  const at = (level: DemoLevel, [x, z]: [number, number], y = 0.05): Vec3 => [
    x,
    (elevations.get(pinacoteca.levels[level].id)?.baseY ?? 0) + y,
    z,
  ]
  return {
    ...pinacoteca,
    elevations,
    at,
    /** Just inside the main (stepped) entrance. */
    entrance: at('ground', [20, 1]),
    /** On the step-free forecourt, outside the west door. */
    accessibleEntrance: at('ground', [-1, 12]),
  }
}
